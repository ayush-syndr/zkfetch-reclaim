import * as readline from 'readline';

const API_BASE_URL = 'https://api.sandbox.avenia.io:10952/v2';
const AUTH_BASE_URL = `${API_BASE_URL}/auth`;
const ACCOUNT_BASE_URL = `${API_BASE_URL}/account`;

interface LoginResponse {
  message?: string;
  error?: string;
}

interface ValidateLoginResponse {
  accessToken: string;
  refreshToken: string;
  error?: string;
}

interface RefreshTokenResponse {
  accessToken: string;
  refreshToken: string;
  error?: string;
}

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

async function login(email: string, password: string): Promise<LoginResponse> {
  try {
    const response = await fetch(`${AUTH_BASE_URL}/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        password,
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { error: data.error || data.message || 'Login failed' };
    }

    return data;
  } catch (error) {
    return { error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` };
  }
}

async function validateLogin(email: string, emailToken: string): Promise<ValidateLoginResponse> {
  try {
    const response = await fetch(`${AUTH_BASE_URL}/validate-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        emailToken,
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { 
        accessToken: '', 
        refreshToken: '', 
        error: data.error || data.message || 'Validation failed' 
      };
    }

    return data as ValidateLoginResponse;
  } catch (error) {
    return { 
      accessToken: '', 
      refreshToken: '', 
      error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

async function refreshToken(refreshToken: string): Promise<RefreshTokenResponse> {
  try {
    const response = await fetch(`${AUTH_BASE_URL}/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refreshToken,
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { 
        accessToken: '', 
        refreshToken: '', 
        error: data.error || data.message || 'Token refresh failed' 
      };
    }

    return data as RefreshTokenResponse;
  } catch (error) {
    return { 
      accessToken: '', 
      refreshToken: '', 
      error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

async function createBeneficiaryWallet(
  accessToken: string,
  walletAddress: string,
  alias?: string,
  description?: string
): Promise<CreateBeneficiaryWalletResponse> {
  try {
    const response = await fetch(`${ACCOUNT_BASE_URL}/beneficiaries/wallets/`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        alias: alias || 'My External Wallet',
        description: description || 'External wallet for USDC on ETHEREUM',
        walletAddress: walletAddress,
        walletChain: 'ETHEREUM',
        walletMemo: '',
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { 
        id: '', 
        error: data.error || data.message || 'Failed to create beneficiary wallet' 
      };
    }

    return data as CreateBeneficiaryWalletResponse;
  } catch (error) {
    return { 
      id: '', 
      error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

async function getFixedRateQuote(
  accessToken: string,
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
      blockchainSendMethod: params.blockchainSendMethod,
    });

    const response = await fetch(`${ACCOUNT_BASE_URL}/quote/fixed-rate?${queryParams.toString()}`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { 
        error: data.error || data.message || 'Failed to get fixed rate quote' 
      };
    }

    return data as FixedRateQuoteResponse;
  } catch (error) {
    return { 
      error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

async function createTicket(
  accessToken: string,
  params: CreateTicketParams
): Promise<CreateTicketResponse> {
  try {
    const response = await fetch(`${ACCOUNT_BASE_URL}/tickets/`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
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
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { 
        id: '', 
        expiration: '',
        error: data.error || data.message || 'Failed to create ticket' 
      };
    }

    return data as CreateTicketResponse;
  } catch (error) {
    return { 
      id: '', 
      expiration: '',
      error: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
}

async function createBeneficiaryWalletFlow(accessToken: string, rl: ReadlineInterface): Promise<string | null> {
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
    const result = await createBeneficiaryWallet(accessToken, walletAddress, alias, description);

    if (result.error) {
      console.error(`Failed to create beneficiary wallet: ${result.error}`);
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

async function getFixedRateQuoteFlow(accessToken: string, rl: ReadlineInterface): Promise<FixedRateQuoteResponse | null> {
  try {
    console.log('\n=== Get Fixed Rate Quote ===\n');
    
    const inputCurrency = await rl.question('Enter input currency: ');
    const inputPaymentMethod = await rl.question('Enter input payment method: ');
    const inputAmount = await rl.question('Enter input amount: ');
    const outputCurrency = await rl.question('Enter output currency: ');
    const inputThirdParty = await rl.question('Enter input third party (true/false, default: false): ') || 'false';
    const outputThirdParty = await rl.question('Enter output third party (true/false, default: false): ') || 'false';
    const outputPaymentMethod = await rl.question('Enter output payment method (e.g., POLYGON, ETHEREUM): ');
    const blockchainSendMethod = await rl.question('Enter blockchain send method (e.g., POLYGON, ETHEREUM): ');

    if (!inputCurrency || !inputPaymentMethod || !inputAmount || !outputCurrency || !outputPaymentMethod  || !blockchainSendMethod) {
      console.error('Error: All required fields must be provided');
      return null;
    }

    console.log('\nGetting fixed rate quote...');
    const result = await getFixedRateQuote(accessToken, {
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
  accessToken: string,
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
    const result = await createTicket(accessToken, {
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

async function loginFlow(): Promise<{ accessToken: string; refreshToken: string } | null> {
  const rl = new ReadlineInterface();

  try {
    console.log('\n=== Avenia Login ===\n');
    const email = await rl.question('Enter your email: ');
    const password = await rl.question('Enter your password: ');

    if (!email || !password) {
      console.error('Error: Email and password are required');
      return null;
    }

    await login(email, password);
    console.log('Login successful! Please check your email for the authorization token.\n');

    const emailToken = await rl.question('Enter the token from your email: ');

    if (!emailToken) {
      console.error('Error: Email token is required');
      return null;
    }

    console.log('\nValidating login...');
    const validateResult = await validateLogin(email, emailToken);

    if (validateResult.error) {
      console.error(`Validation failed: ${validateResult.error}`);
      return null;
    }

    console.log('Login validated successfully!\n');
    console.log('Access Token:', validateResult.accessToken);
    console.log('Refresh Token:', validateResult.refreshToken);
    console.log('\nRemember not to share these tokens with anyone.\n');

    const tokens = {
      accessToken: validateResult.accessToken,
      refreshToken: validateResult.refreshToken,
    };

    // Step 1: Run beneficiary wallet creation workflow
    const beneficiaryWalletId = await createBeneficiaryWalletFlow(tokens.accessToken, rl);
    
    if (!beneficiaryWalletId) {
      console.error('Failed to create beneficiary wallet. Cannot proceed.');
      return null;
    }

    // Step 2: Get fixed rate quote
    const quote = await getFixedRateQuoteFlow(tokens.accessToken, rl);
    
    if (!quote || !quote.quoteToken) {
      console.error('Failed to get quote or quote token is missing. Cannot proceed.');
      return null;
    }

    // Step 3: Create ticket
    await createTicketFlow(tokens.accessToken, quote.quoteToken, beneficiaryWalletId, rl);

    return tokens;
  } catch (error) {
    console.error('Error during login flow:', error);
    return null;
  } finally {
    rl.close();
  }
}

export { login, validateLogin, refreshToken, loginFlow, createBeneficiaryWallet, createBeneficiaryWalletFlow, getFixedRateQuote, getFixedRateQuoteFlow, createTicket, createTicketFlow };

if (require.main === module) {
  loginFlow()
    .then((tokens) => {
      if (tokens) {
        console.log('\nLogin process completed successfully!');
        process.exit(0);
      } else {
        console.log('\nLogin process failed.');
        process.exit(1);
      }
    })
    .catch((error) => {
      console.error('Unexpected error:', error);
      process.exit(1);
    });
}
