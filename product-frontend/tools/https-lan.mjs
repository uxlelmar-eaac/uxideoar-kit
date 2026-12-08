#!/usr/bin/env node
/**
 * HTTPS en la red local para usar el micrófono desde el teléfono u otro equipo.
 *
 * Los navegadores solo dejan grabar en https:// o en localhost. Este proxy, sin dependencias,
 * escucha en https://<IP-de-este-equipo>:3443 y reenvía todo (también el websocket de recarga)
 * al frontend que ya corre en http://127.0.0.1:3005. Los certificados se crean con openssl
 * la primera vez, fuera del repositorio, en ~/.local/share/uxideoar/https-lan:
 *   - una autoridad local (uxideoar-ca.crt) restringida a IPs privadas, localhost y *.local,
 *     que puedes instalar en el teléfono para no ver el aviso de seguridad;
 *   - un certificado para las IPs de este equipo, que se renueva solo si cambian.
 *
 * Uso:  pnpm dev:https-lan   (con `pnpm dev` corriendo en otra terminal)
 * Variables opcionales: HTTPS_LAN_PORT=3443  HTTPS_LAN_TARGET=http://127.0.0.1:3005
 *                       HTTPS_LAN_DIR=...    HTTPS_LAN_HOSTS="192.168.0.50,miequipo.local"
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.HTTPS_LAN_PORT ?? 3443);
const TARGET = new URL(process.env.HTTPS_LAN_TARGET ?? 'http://127.0.0.1:3005');
const DIR =
  process.env.HTTPS_LAN_DIR ?? path.join(os.homedir(), '.local', 'share', 'uxideoar', 'https-lan');
const CA_PATH = '/uxideoar-ca.crt';

const lanAddresses = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .filter(address => address && address.family === 'IPv4' && !address.internal)
    .map(address => address.address);

const isPrivateIp = ip =>
  /^10\./.test(ip) ||
  /^192\.168\./.test(ip) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
  /^127\./.test(ip);

function hostsForCertificate() {
  const extra = (process.env.HTTPS_LAN_HOSTS ?? '')
    .split(',')
    .map(host => host.trim())
    .filter(Boolean);
  const ips = new Set(['127.0.0.1', ...lanAddresses().filter(isPrivateIp)]);
  const names = new Set(['localhost', `${os.hostname().split('.')[0]}.local`]);
  for (const host of extra) (net.isIP(host) ? ips : names).add(host);
  return { ips: [...ips], names: [...names] };
}

const openssl = args => execFileSync('openssl', args, { stdio: ['ignore', 'ignore', 'pipe'] });

function ensureCertificates() {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const file = name => path.join(DIR, name);

  if (!existsSync(file('ca.key')) || !existsSync(file('ca.crt'))) {
    // The local CA can only vouch for private addresses and local names, never for real sites.
    writeFileSync(
      file('ca.cnf'),
      [
        '[req]',
        'distinguished_name = dn',
        'x509_extensions = v3_ca',
        'prompt = no',
        '[dn]',
        'CN = Uxideoar red local',
        '[v3_ca]',
        'basicConstraints = critical, CA:TRUE, pathlen:0',
        'keyUsage = critical, keyCertSign, cRLSign',
        'subjectKeyIdentifier = hash',
        'nameConstraints = critical, permitted;IP:10.0.0.0/255.0.0.0, permitted;IP:172.16.0.0/255.240.0.0, ' +
          'permitted;IP:192.168.0.0/255.255.0.0, permitted;IP:127.0.0.0/255.0.0.0, permitted;DNS:localhost, permitted;DNS:local',
        '',
      ].join('\n'),
    );
    openssl([
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-sha256',
      '-days',
      '3650',
      '-keyout',
      file('ca.key'),
      '-out',
      file('ca.crt'),
      '-config',
      file('ca.cnf'),
    ]);
    chmodSync(file('ca.key'), 0o600);
    console.log(`Autoridad local creada en ${file('ca.crt')}`);
  }

  const { ips, names } = hostsForCertificate();
  const wanted = [...ips.map(ip => `IP:${ip}`), ...names.map(name => `DNS:${name}`)].join(', ');
  const current = existsSync(file('server.sans')) ? readFileSync(file('server.sans'), 'utf8') : '';
  if (current !== wanted || !existsSync(file('server.key')) || !existsSync(file('server.crt'))) {
    writeFileSync(
      file('server.cnf'),
      [
        '[req]',
        'distinguished_name = dn',
        'prompt = no',
        '[dn]',
        'CN = Uxideoar en la red local',
        '[v3_server]',
        'basicConstraints = critical, CA:FALSE',
        'keyUsage = critical, digitalSignature, keyEncipherment',
        'extendedKeyUsage = serverAuth',
        `subjectAltName = ${wanted}`,
        '',
      ].join('\n'),
    );
    openssl([
      'req',
      '-new',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-keyout',
      file('server.key'),
      '-out',
      file('server.csr'),
      '-config',
      file('server.cnf'),
    ]);
    // iOS refuses server certificates valid for more than 825 days.
    openssl([
      'x509',
      '-req',
      '-in',
      file('server.csr'),
      '-CA',
      file('ca.crt'),
      '-CAkey',
      file('ca.key'),
      '-CAcreateserial',
      '-days',
      '800',
      '-sha256',
      '-extfile',
      file('server.cnf'),
      '-extensions',
      'v3_server',
      '-out',
      file('server.crt'),
    ]);
    chmodSync(file('server.key'), 0o600);
    writeFileSync(file('server.sans'), wanted);
    console.log(`Certificado para ${wanted}`);
  }
  return {
    key: readFileSync(file('server.key')),
    cert: Buffer.concat([readFileSync(file('server.crt')), readFileSync(file('ca.crt'))]),
    ca: readFileSync(file('ca.crt')),
    ips,
  };
}

const { key, cert, ca, ips } = ensureCertificates();

const forwardedHeaders = req => ({
  ...req.headers,
  'x-forwarded-proto': 'https',
  'x-forwarded-host': req.headers.host ?? '',
  'x-forwarded-for': [req.headers['x-forwarded-for'], req.socket.remoteAddress]
    .filter(Boolean)
    .join(', '),
});

const server = https.createServer({ key, cert }, (req, res) => {
  if (req.url === CA_PATH) {
    res.writeHead(200, {
      'Content-Type': 'application/x-x509-ca-cert',
      'Content-Disposition': 'attachment; filename="uxideoar-ca.crt"',
    });
    res.end(ca);
    return;
  }
  const upstream = http.request(
    {
      host: TARGET.hostname,
      port: TARGET.port || 80,
      method: req.method,
      path: req.url,
      headers: forwardedHeaders(req),
    },
    answer => {
      res.writeHead(answer.statusCode ?? 502, answer.rawHeaders);
      answer.pipe(res);
    },
  );
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`No responde el frontend en ${TARGET.origin}. ¿Está corriendo \`pnpm dev\`?`);
  });
  req.pipe(upstream);
});

// Hot reload and any other websocket go straight through.
server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(Number(TARGET.port || 80), TARGET.hostname, () => {
    const headers = forwardedHeaders(req);
    const lines = Object.entries(headers).flatMap(([name, value]) =>
      Array.isArray(value) ? value.map(item => `${name}: ${item}`) : [`${name}: ${value}`],
    );
    upstream.write(
      `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${lines.join('\r\n')}\r\n\r\n`,
    );
    if (head?.length) upstream.write(head);
    upstream.pipe(socket).pipe(upstream);
  });
  const close = () => {
    upstream.destroy();
    socket.destroy();
  };
  upstream.on('error', close);
  socket.on('error', close);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\nUxideoar por HTTPS en la red local -> ${TARGET.origin}`);
  for (const ip of ips.filter(ip => !ip.startsWith('127.'))) console.log(`  https://${ip}:${PORT}`);
  console.log(`  https://localhost:${PORT}`);
  console.log(`\nAutoridad local para instalar en el teléfono: https://<IP>:${PORT}${CA_PATH}`);
  console.log('Ctrl+C para detener.');
});
