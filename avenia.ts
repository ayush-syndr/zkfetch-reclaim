import * as readline from 'readline';
import { makeAuthenticatedRequest, loadPrivateKey } from './apiKeyAuth';

const API_BASE_URL = 'https://api.sandbox.avenia.io:10952/v2';
const ACCOUNT_BASE_URL = `${API_BASE_URL}/account`;

interface CreateBeneficiaryWalletResponse {
  id: string;
  error?: string;
}

interface FixedRateQuoteParams {
  inputCurrency: string;
  inputPaymentMethod: string;
  inputAmount: string;
  outputCurrency: string;
  inputThirdParty: string;
  outputThirdParty: string;
  outputPaymentMethod: string;
  blockchainSendMethod: string;
}

interface FixedRateQuoteResponse {
  [key: string]: any;
  error?: string;
  quoteToken?: string;
}

interface Permit {
  r: string;
  s: string;
  v: number;
  nonce: number;
  deadline: number;
}

interface CreateTicketParams {
  quoteToken: string;
  walletAddress: string;
  permit: Permit;
  beneficiaryWalletId: string;
}

interface CreateTicketResponse {
  id: string;
  expiration: string;
  error?: string;
}

class ReadlineInterface {
  private rl: readline.Interface;

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }

  question(query: string): Promise<string> {
    return new Promise((resolve) => {
      this.rl.question(query, (answer) => {
        resolve(answer);
      });
    });
  }

  close() {
    this.rl.close();
  }
}

async function createBeneficiaryWallet(
  apiKey: string,
  walletAddress: string,
  alias?: string,
  description?: string
): Promise<CreateBeneficiaryWalletResponse> {
  try {
    const requestUri = '/v2/account/beneficiaries/wallets/';
    const body = {
      alias: alias || 'My External Wallet',
      description: description || 'External wallet for USDC on ETHEREUM',
      walletAddress: walletAddress,
      walletChain: 'ETHEREUM',
      walletMemo: '',
    };

    const { data } = await makeAuthenticatedRequest<CreateBeneficiaryWalletResponse>(
      apiKey,
      `${ACCOUNT_BASE_URL}/beneficiaries/wallets/`,
      'POST',
      requestUri,
      body
    );

    return data;
  } catch (error) {
    return { 
      id: '', 
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function getFixedRateQuote(
  apiKey: string,
  params: FixedRateQuoteParams
): Promise<FixedRateQuoteResponse> {
  try {
    const queryParams = new URLSearchParams({
      inputCurrency: params.inputCurrency,
      inputPaymentMethod: params.inputPaymentMethod,
      outputCurrency: params.outputCurrency,
      outputPaymentMethod: params.outputPaymentMethod,
      inputAmount: params.inputAmount,
      inputThirdParty: params.inputThirdParty,
      outputThirdParty: params.outputThirdParty,
      blockchainSendMethod: "PERMIT",
    });

    const requestUri = `/v2/account/quote/fixed-rate?${queryParams.toString()}`;

    const { data } = await makeAuthenticatedRequest<FixedRateQuoteResponse>(
      apiKey,
      `${ACCOUNT_BASE_URL}/quote/fixed-rate?${queryParams.toString()}`,
      'GET',
      requestUri
    );

    return data;
  } catch (error) {
    return { 
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function createTicket(
  apiKey: string,
  params: CreateTicketParams
): Promise<CreateTicketResponse> {
  try {
    const requestUri = '/v2/account/tickets/';
    const body = {
      quoteToken: params.quoteToken,
      ticketBlockchainInput: {
        walletAddress: params.walletAddress,
        permit: {
          r: params.permit.r,
          s: params.permit.s,
          v: params.permit.v,
          nonce: params.permit.nonce,
          deadline: params.permit.deadline,
        },
      },
      ticketBlockchainOutput: {
        beneficiaryWalletId: params.beneficiaryWalletId,
      },
    };

    const { data } = await makeAuthenticatedRequest<CreateTicketResponse>(
      apiKey,
      `${ACCOUNT_BASE_URL}/tickets/`,
      'POST',
      requestUri,
      body
    );

    return data;
  } catch (error) {
    return { 
      id: '', 
      expiration: '',
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

async function createBeneficiaryWalletFlow(apiKey: string, rl: ReadlineInterface): Promise<string | null> {
  try {
    console.log('\n=== Create Beneficiary Wallet ===\n');
    
    const walletAddress = await rl.question('Enter wallet address: ');
    
    if (!walletAddress) {
      console.error('Error: Wallet address is required');
      return null;
    }

    const alias = await rl.question('Enter alias (optional, press Enter for default): ') || undefined;
    const description = await rl.question('Enter description (optional, press Enter for default): ') || undefined;

    console.log('\nCreating beneficiary wallet...');
    const result = await createBeneficiaryWallet(apiKey, walletAddress, alias, description);

    if (result.error) {
      console.error(`\n❌ Failed to create beneficiary wallet: ${result.error}`);
      if (result.error.includes('Unauthorized') || result.error.includes('401')) {
        console.error('\n💡 Troubleshooting tips:');
        console.error('1. Verify your API Key UUID is correct');
        console.error('2. Ensure your private key matches the public key registered with this API Key');
        console.error('3. Check that your API Key is active and not revoked');
        console.error('4. Verify your IP address is allowed (if IP whitelisting is configured)\n');
      }
      return null;
    }

    console.log('Beneficiary wallet created successfully!');
    console.log('Wallet ID:', result.id);
    
    return result.id;
  } catch (error) {
    console.error('Error during beneficiary wallet creation:', error);
    return null;
  }
}

async function getFixedRateQuoteFlow(apiKey: string, rl: ReadlineInterface): Promise<FixedRateQuoteResponse | null> {
  try {
    console.log('\n=== Get Fixed Rate Quote ===\n');
    
    const inputCurrency = await rl.question('Enter input currency: ');
    const inputPaymentMethod = await rl.question('Enter input payment method: ');
    const inputAmount = await rl.question('Enter input amount: ');
    const outputCurrency = await rl.question('Enter output currency: ');
    const inputThirdParty = await rl.question('Enter input third party (true/false, default: false): ') || 'false';
    const outputThirdParty = await rl.question('Enter output third party (true/false, default: false): ') || 'false';
    const outputPaymentMethod = await rl.question('Enter output payment method (e.g., POLYGON, ETHEREUM): ');
    const blockchainSendMethod = await rl.question('Enter blockchain send method (e.g., PERMIT): ');

    if (!inputCurrency || !inputPaymentMethod || !inputAmount || !outputCurrency || !outputPaymentMethod  || !blockchainSendMethod) {
      console.error('Error: All required fields must be provided');
      return null;
    }

    console.log('\nGetting fixed rate quote...');
    const result = await getFixedRateQuote(apiKey, {
      inputCurrency,
      inputPaymentMethod,
      outputCurrency,
      outputPaymentMethod,
      inputAmount,
      inputThirdParty,
      outputThirdParty,
      blockchainSendMethod,
    });

    if (result.error) {
      console.error(`Failed to get fixed rate quote: ${result.error}`);
      return null;
    }

    console.log('Fixed rate quote retrieved successfully!');
    console.log('Quote:', JSON.stringify(result, null, 2));
    
    return result;
  } catch (error) {
    console.error('Error during fixed rate quote retrieval:', error);
    return null;
  }
}

async function createTicketFlow(
  apiKey: string,
  quoteToken: string,
  beneficiaryWalletId: string,
  rl: ReadlineInterface
): Promise<CreateTicketResponse | null> {
  try {
    console.log('\n=== Create Ticket ===\n');
    
    const walletAddress = await rl.question('Enter wallet address: ');
    
    if (!walletAddress) {
      console.error('Error: Wallet address is required');
      return null;
    }

    console.log('\nGenerating permit signature...');
    console.log('Note: You will need to run the Go permit generator to get r, s, v, nonce, and deadline.');
    console.log('Run: go run permit.go');
    
    const permitR = await rl.question('Enter permit r: ');
    const permitS = await rl.question('Enter permit s: ');
    const permitV = await rl.question('Enter permit v: ');
    const permitNonce = await rl.question('Enter permit nonce: ');
    const permitDeadline = await rl.question('Enter permit deadline: ');

    if (!permitR || !permitS || !permitV || !permitNonce || !permitDeadline) {
      console.error('Error: All permit fields are required');
      return null;
    }

    const permit: Permit = {
      r: permitR.startsWith('0x') ? permitR : `0x${permitR}`,
      s: permitS.startsWith('0x') ? permitS : `0x${permitS}`,
      v: parseInt(permitV, 10),
      nonce: parseInt(permitNonce, 10),
      deadline: parseInt(permitDeadline, 10),
    };

    console.log('\nCreating ticket...');
    const result = await createTicket(apiKey, {
      quoteToken,
      walletAddress,
      permit,
      beneficiaryWalletId,
    });

    if (result.error) {
      console.error(`Failed to create ticket: ${result.error}`);
      return null;
    }

    console.log('Ticket created successfully!');
    console.log('Ticket ID:', result.id);
    console.log('Expiration:', result.expiration);
    
    return result;
  } catch (error) {
    console.error('Error during ticket creation:', error);
    return null;
  }
}

async function apiKeyFlow(): Promise<void> {
  const rl = new ReadlineInterface();

  try {
    console.log('\n=== Avenia API Key Workflow ===\n');
    
    // Check if private key exists
    try {
      loadPrivateKey();
      console.log('✓ Private key found\n');
    } catch (error) {
      console.error('❌ Private key not found!');
      console.error('Please generate a key pair first by running: npm run generate-keys');
      console.error('Or: ts-node generateKeys.ts\n');
      return;
    }

    const apiKey = await rl.question('Enter your API Key UUID: ');

    if (!apiKey) {
      console.error('Error: API Key is required');
      return;
    }

    // Validate that it looks like a UUID (not a public key)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(apiKey.trim())) {
      console.error('\n❌ Error: Invalid API Key format!');
      console.error('The API Key should be a UUID (e.g., dc96d0f8-ac73-4abe-ade3-c6d14e3e22fb)');
      console.error('\nNote: You entered what looks like a public key.');
      console.error('After registering your public key with Avenia API, you receive an API Key UUID.');
      console.error('Use that UUID here, not the public key itself.\n');
      return;
    }

    console.log('\n✓ Using API Key:', apiKey.trim());

    // Step 1: Run beneficiary wallet creation workflow
    const beneficiaryWalletId = await createBeneficiaryWalletFlow(apiKey.trim(), rl);
    
    if (!beneficiaryWalletId) {
      console.error('Failed to create beneficiary wallet. Cannot proceed.');
      return;
    }

    // Step 2: Get fixed rate quote
    const quote = await getFixedRateQuoteFlow(apiKey.trim(), rl);
    
    if (!quote || !quote.quoteToken) {
      console.error('Failed to get quote or quote token is missing. Cannot proceed.');
      return;
    }

    // Step 3: Create ticket
    await createTicketFlow(apiKey.trim(), quote.quoteToken, beneficiaryWalletId, rl);

    console.log('\n✓ Workflow completed successfully!');
  } catch (error) {
    console.error('Error during workflow:', error);
  } finally {
    rl.close();
  }
}

export { createBeneficiaryWallet, createBeneficiaryWalletFlow, getFixedRateQuote, getFixedRateQuoteFlow, createTicket, createTicketFlow, apiKeyFlow };

if (require.main === module) {
  apiKeyFlow()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      console.error('Unexpected error:', error);
      process.exit(1);
    });
}
