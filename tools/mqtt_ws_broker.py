#!/usr/bin/env python3
"""
Minimal MQTT 3.1.1 broker over RFC6455 WebSockets — for local verification only.

The sandbox used to validate this app only allows outbound 22/43/80/443/465/587/993,
so the public brokers the app ships with (broker.emqx.io:8084, broker.hivemq.com:8884)
cannot be reached from here. This broker speaks the same wire protocol the app uses
(MQTT 3.1.1 over WebSocket, binary frames), so the whole room/state/action path can be
exercised end-to-end with two real browser contexts.

    python3 tools/mqtt_ws_broker.py --port 8765

Supported: CONNECT/CONNACK, SUBSCRIBE/SUBACK, UNSUBSCRIBE/UNSUBACK, PUBLISH (QoS 0/1
in, QoS 0 out), PINGREQ/PINGRESP, DISCONNECT, retained messages, +/# wildcards.
"""
import argparse, base64, hashlib, socket, socketserver, struct, threading, time

GUID = b'258EAFA5-E914-47DA-95CA-C5AB0DC85B11'


# ---------------- websocket framing ----------------
def ws_handshake(conn):
    data = b''
    while b'\r\n\r\n' not in data:
        chunk = conn.recv(4096)
        if not chunk:
            return None
        data += chunk
        if len(data) > 65536:
            return None
    head = data.split(b'\r\n\r\n', 1)[0].decode('latin1')
    lines = head.split('\r\n')
    headers = {}
    for line in lines[1:]:
        if ':' in line:
            k, v = line.split(':', 1)
            headers[k.strip().lower()] = v.strip()
    key = headers.get('sec-websocket-key')
    if not key:
        return None
    accept = base64.b64encode(hashlib.sha1(key.encode() + GUID).digest()).decode()
    proto = headers.get('sec-websocket-protocol')
    resp = ['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
            f'Sec-WebSocket-Accept: {accept}']
    if proto:
        resp.append(f'Sec-WebSocket-Protocol: {proto.split(",")[0].strip()}')
    conn.sendall(('\r\n'.join(resp) + '\r\n\r\n').encode())
    return True


def recv_exact(conn, n):
    buf = b''
    while len(buf) < n:
        chunk = conn.recv(n - len(buf))
        if not chunk:
            return None
        buf += chunk
    return buf


def read_frame(conn):
    hdr = recv_exact(conn, 2)
    if not hdr:
        return None
    b0, b1 = hdr[0], hdr[1]
    fin = b0 & 0x80
    op = b0 & 0x0F
    masked = b1 & 0x80
    ln = b1 & 0x7F
    if ln == 126:
        ext = recv_exact(conn, 2)
        if not ext:
            return None
        ln = struct.unpack('!H', ext)[0]
    elif ln == 127:
        ext = recv_exact(conn, 8)
        if not ext:
            return None
        ln = struct.unpack('!Q', ext)[0]
    mask = None
    if masked:
        mask = recv_exact(conn, 4)
        if not mask:
            return None
    payload = recv_exact(conn, ln) if ln else b''
    if payload is None:
        return None
    if mask:
        payload = bytes(payload[i] ^ mask[i % 4] for i in range(len(payload)))
    return fin, op, payload


def send_frame(conn, payload, op=0x2):
    if isinstance(payload, str):
        payload = payload.encode()
    ln = len(payload)
    hdr = bytes([0x80 | op])
    if ln < 126:
        hdr += bytes([ln])
    elif ln < 65536:
        hdr += bytes([126]) + struct.pack('!H', ln)
    else:
        hdr += bytes([127]) + struct.pack('!Q', ln)
    conn.sendall(hdr + payload)


# ---------------- mqtt ----------------
def read_varint(buf, i):
    mult, val = 1, 0
    while True:
        if i >= len(buf):
            return None, i
        b = buf[i]
        i += 1
        val += (b & 0x7F) * mult
        if not (b & 0x80):
            return val, i
        mult *= 128
        if mult > 128 ** 4:
            return None, i


def encode_remaining(n):
    out = bytearray()
    while True:
        b = n % 128
        n //= 128
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def topic_match(filt, topic):
    f = filt.split('/')
    t = topic.split('/')
    i = 0
    while i < len(f):
        if f[i] == '#':
            return True
        if i >= len(t):
            return False
        if f[i] != '+' and f[i] != t[i]:
            return False
        i += 1
    return i == len(t)


class Client:
    def __init__(self, conn, addr):
        self.conn = conn
        self.addr = addr
        self.subs = set()
        self.alive = True
        self.wlock = threading.Lock()
        self.cid = None

    def send(self, data):
        with self.wlock:
            try:
                send_frame(self.conn, data)
            except Exception:
                self.alive = False


class Broker:
    def __init__(self):
        self.clients = set()
        self.retained = {}
        self.lock = threading.Lock()

    def publish(self, topic, payload, retain=False):
        pkt = bytearray()
        body = bytearray()
        tb = topic.encode()
        body += struct.pack('!H', len(tb)) + tb
        body += payload
        pkt.append(0x30)
        pkt += encode_remaining(len(body))
        pkt += body
        data = bytes(pkt)
        if retain:
            with self.lock:
                if payload:
                    self.retained[topic] = (data, payload)
                else:
                    self.retained.pop(topic, None)
        with self.lock:
            targets = [c for c in self.clients if any(topic_match(f, topic) for f in c.subs)]
        for c in targets:
            c.send(data)

    def add(self, c):
        with self.lock:
            self.clients.add(c)

    def remove(self, c):
        with self.lock:
            self.clients.discard(c)


BROKER = Broker()


def handle_mqtt(c, buf):
    """Parse as many complete mqtt packets from buf; return leftover bytes."""
    while True:
        if len(buf) < 2:
            return buf
        b0 = buf[0]
        typ = b0 >> 4
        rem, i = read_varint(buf, 1)
        if rem is None:
            return buf
        if len(buf) < i + rem:
            return buf
        body = buf[i:i + rem]
        buf = buf[i + rem:]
        try:
            dispatch(c, typ, b0 & 0x0F, body)
        except Exception as e:
            print('  dispatch error', typ, e)
        if typ == 14:
            c.alive = False
            return b''


def dispatch(c, typ, flags, body):
    if typ == 1:  # CONNECT
        # client id
        j = 0
        plen = struct.unpack('!H', body[j:j + 2])[0]; j += 2
        j += plen  # protocol name
        j += 1     # level
        j += 1     # flags
        j += 2     # keepalive
        cid_len = struct.unpack('!H', body[j:j + 2])[0]; j += 2
        c.cid = body[j:j + cid_len].decode('utf-8', 'replace') or ('auto-%d' % time.time_ns())
        BROKER.add(c)
        c.send(bytes([0x20, 0x02, 0x00, 0x00]))
        print(f'  CONNECT {c.cid} from {c.addr[0]}:{c.addr[1]}')
    elif typ == 3:  # PUBLISH
        qos = (flags >> 1) & 0x03
        retain = flags & 0x01
        tl = struct.unpack('!H', body[0:2])[0]
        topic = body[2:2 + tl].decode('utf-8', 'replace')
        j = 2 + tl
        if qos:
            pid = struct.unpack('!H', body[j:j + 2])[0]; j += 2
            if qos == 1:
                c.send(bytes([0x40, 0x02]) + struct.pack('!H', pid))
        payload = body[j:]
        BROKER.publish(topic, payload, retain=bool(retain))
    elif typ == 8:  # SUBSCRIBE
        pid = struct.unpack('!H', body[0:2])[0]
        j = 2
        codes = bytearray()
        new = []
        while j < len(body):
            tl = struct.unpack('!H', body[j:j + 2])[0]; j += 2
            filt = body[j:j + tl].decode('utf-8', 'replace'); j += tl
            j += 1  # requested qos
            new.append(filt)
            codes.append(0x00)
        for f in new:
            c.subs.add(f)
        c.send(bytes([0x90, 2 + len(codes)]) + struct.pack('!H', pid) + bytes(codes))
        # retained
        with BROKER.lock:
            rets = [(t, v) for t, v in BROKER.retained.items() if any(topic_match(f, t) for f in new)]
        for t, (data, payload) in rets:
            c.send(data)
        print(f'  SUBSCRIBE {c.cid} {new}')
    elif typ == 10:  # UNSUBSCRIBE
        pid = struct.unpack('!H', body[0:2])[0]
        j = 2
        while j < len(body):
            tl = struct.unpack('!H', body[j:j + 2])[0]; j += 2
            filt = body[j:j + tl].decode('utf-8', 'replace'); j += tl
            c.subs.discard(filt)
        c.send(bytes([0xB0, 0x02]) + struct.pack('!H', pid))
    elif typ == 12:  # PINGREQ
        c.send(bytes([0xD0, 0x00]))
    elif typ == 14:  # DISCONNECT
        pass


class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        conn = self.request
        conn.settimeout(600)
        if not ws_handshake(conn):
            return
        c = Client(conn, self.client_address)
        buf = b''
        try:
            while c.alive:
                fr = read_frame(conn)
                if fr is None:
                    break
                fin, op, payload = fr
                if op == 0x8:
                    break
                if op == 0x9:
                    send_frame(conn, payload, 0xA)
                    continue
                if op in (0x1, 0x2, 0x0):
                    buf += payload
                    buf = handle_mqtt(c, buf)
        except Exception:
            pass
        finally:
            BROKER.remove(c)
            try:
                conn.close()
            except Exception:
                pass
            print(f'  DISCONNECT {c.cid}')


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--host', default='127.0.0.1')
    a = ap.parse_args()
    srv = Server((a.host, a.port), Handler)
    print(f'local mqtt-over-ws broker on ws://{a.host}:{a.port}/mqtt')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
