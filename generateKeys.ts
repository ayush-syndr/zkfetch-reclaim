import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Generates RSA public and private key pair
 * @param keySize Key size in bits (default: 2048)
 * @param outputDir Directory to save keys (default: current directory)
 */
export function generateKeyPair(keySize: number = 2048, outputDir?: string): void {
  const dir = outputDir || process.cwd();
  const privateKeyPath = path.join(dir, 'private_key.pem');
  const publicKeyPath = path.join(dir, 'public_key.pem');

  // Generate key pair
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: keySize,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  // Save private key
  fs.writeFileSync(privateKeyPath, privateKey);
  console.log(`✓ Private key saved to: ${privateKeyPath}`);

  // Save public key
  fs.writeFileSync(publicKeyPath, publicKey);
  console.log(`✓ Public key saved to: ${publicKeyPath}`);

  console.log('\n⚠️  IMPORTANT: Keep your private key secure and never share it!');
  console.log('✓ The private_key.pem file is already in .gitignore');
  
  console.log('\n📋 Next steps:');
  console.log('1. Use the public key (public_key.pem) to register an API key with Avenia API');
  console.log('2. Format the public key for the API (replace newlines with \\n):');
  console.log('   Run: sed -e \'/^$/d\' -e \':a\' -e \'N\' -e \'$!ba\' -e \'s/\\n/\\\\n/g\' public_key.pem');
  console.log('3. Register your API key at: https://api.sandbox.avenia.io:10952/v2/auth/api-keys/');
  console.log('4. Save your API key UUID for use in the application');
}

if (require.main === module) {
  generateKeyPair();
}
