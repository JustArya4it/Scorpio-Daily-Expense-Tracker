import forge from 'node-forge';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

console.log('Generating RSA 2048 keypair for debug keystore...');
const keys = forge.pki.rsa.generateKeyPair(2048);

console.log('Creating X.509 certificate...');
const cert = forge.pki.createCertificate();
cert.publicKey = keys.publicKey;
cert.serialNumber = '01' + crypto.randomBytes(8).toString('hex');
cert.validity.notBefore = new Date();
cert.validity.notAfter = new Date();
cert.validity.notAfter.setFullYear(cert.validity.notBefore.getFullYear() + 30); // 30 years validity

const attrs = [
  { name: 'commonName', value: 'Android Debug' },
  { name: 'organizationName', value: 'Android' },
  { name: 'countryName', value: 'US' }
];

cert.setSubject(attrs);
cert.setIssuer(attrs);

// Self-sign certificate with SHA-256
cert.sign(keys.privateKey, forge.md.sha256.create());

// Convert cert to DER format to compute exact SHA-1 and SHA-256 fingerprint
const certAsn1 = forge.pki.certificateToAsn1(cert);
const certDerBinary = forge.asn1.toDer(certAsn1).getBytes();
const certDerBuffer = Buffer.from(certDerBinary, 'binary');

const sha1Fingerprint = crypto.createHash('sha1').update(certDerBuffer).digest('hex').toUpperCase().match(/.{2}/g).join(':');
const sha256Fingerprint = crypto.createHash('sha256').update(certDerBuffer).digest('hex').toUpperCase().match(/.{2}/g).join(':');

console.log('====================================================');
console.log('PERMANENT DEBUG KEYSTORE FINGERPRINTS:');
console.log('SHA-1:   ' + sha1Fingerprint);
console.log('SHA-256: ' + sha256Fingerprint);
console.log('====================================================');

// Create PKCS#12 keystore
const p12Asn1 = forge.pkcs12.toPkcs12Asn1(
  keys.privateKey,
  [cert],
  'android', // password
  {
    algorithm: '3des',
    friendlyName: 'androiddebugkey',
    generateLocalKeyId: true
  }
);

const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
const p12Buffer = Buffer.from(p12Der, 'binary');

const keystorePath = path.resolve('android', 'app', 'debug.keystore');
fs.writeFileSync(keystorePath, p12Buffer);
console.log('Wrote keystore to: ' + keystorePath);

// Save fingerprints to a json file for workflow and docs
fs.writeFileSync('keystore-fingerprints.json', JSON.stringify({
  sha1: sha1Fingerprint,
  sha256: sha256Fingerprint,
  alias: 'androiddebugkey',
  password: 'android',
  keystorePath: 'android/app/debug.keystore'
}, null, 2));
