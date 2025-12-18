import express, { Request, Response } from 'express';
import { ReclaimClient } from '@reclaimprotocol/zk-fetch';
import { transformForOnchain, verifyProof, Proof } from '@reclaimprotocol/js-sdk';
import dotenv from 'dotenv';
import fs from 'fs';
dotenv.config();

// Initialize the ReclaimClient with the app id and app secret (you can get these from the Reclaim dashboard - https://dev.reclaimprotocol.org/) 
const reclaimClient = new ReclaimClient(process.env.APP_ID!, process.env.APP_SECRET!);
const app = express();


app.get('/', (_: Request, res: Response) => {
    res.send('gm gm! api is running');
});

app.get('/generateProof', async (_: Request, res: Response) => {
    try{
        // URL to fetch the data from - in this case, the price of Ethereum in USD from the CoinGecko API
        const url = 'https://api.hyperliquid.xyz/info';
        /* 
        * Fetch the data from the API and generate a proof for the response. 
        * The proof will contain the USD price of Ethereum. 
        */ 
        const proof = await reclaimClient.zkFetch(url, {
          // public options for the fetch request 
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body : JSON.stringify({
            type: 'meta'
          })
        }, {
          // options for the proof generation
          // responseMatches: [
          //   /* 
          //   * The proof will match the response body with the regex pattern (search for the price of ethereum in the response body 
          //   the regex will capture the price in the named group 'price').
          //   * to extract the price of Ethereum in USD. (e.g. {"ethereum":{"usd":3000}}) 
          //   */ 
          //   {
          //       "type": "regex",
          //       "value": 'ethereum":{"usd":(?<price>.*?)}}',
          //   }
          // ],
          // responseRedactions: [{
          //   regex: 'ethereum":{"usd":(?<price>.*?)}}'
          // }]
        });
      
        if(!proof) {
          return res.status(400).send('Failed to generate proof');
        }
        // Verify the proof
        // const isValid = await verifyProof(proof);
        // if(!isValid) {
        //   return res.status(400).send('Proof is invalid');
        // }
        // Transform the proof data to be used on-chain (for the contract)
         const proofData = await transformForOnchain(proof as Proof);
        return res.status(200).json({ transformedProof: proofData, proof });
    }
    catch(e){
        console.log(e);
        return res.status(500).send(e);
    }
})

// Simple Geth JSON-RPC proxy to get latest block number
app.get('/getBlockNumber', async (_: Request, res: Response) => {
  try {
    const rpcUrl = process.env.GETH_RPC_URL || 'https://eth.llamarpc.com';
    const payload = {
      jsonrpc: '2.0',
      id: 1,
      method: 'eth_blockNumber',
      params: [] as unknown[],
    };
    const r = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    } as RequestInit);
    if (!r.ok) {
      const text = await r.text();
      return res.status(502).json({ error: 'Upstream error', detail: text });
    }
    const data = await r.json();
    return res.status(200).json(data);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Failed to query Geth RPC' });
  }
});


const PORT = process.env.PORT ? parseInt(process.env.PORT) : null;
const SOCKET_PATH = process.env.SOCKET_PATH || '/tmp/zkfetch.sock';

// Start server on HTTP port (if PORT is set) or Unix domain socket
if (PORT) {
  // HTTP mode - for standalone Docker server
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`App is listening on HTTP port ${PORT}`);
  });

  // Cleanup on shutdown
  const cleanup = () => {
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
} else {
  // Unix socket mode - for docker-compose with Go client
  // Remove existing socket file if it exists (from previous run)
  if (fs.existsSync(SOCKET_PATH)) {
    try {
      fs.unlinkSync(SOCKET_PATH);
    } catch (err) {
      console.error(`Failed to remove existing socket at ${SOCKET_PATH}:`, err);
      process.exit(1);
    }
  }

  // Start server on Unix domain socket
  const server = app.listen(SOCKET_PATH, () => {
    try {
      // Ensure broad permissions so other local processes can connect
      fs.chmodSync(SOCKET_PATH, 0o777);
    } catch (err) {
      console.warn(`Failed to chmod ${SOCKET_PATH}:`, err);
    }
    console.log(`App is listening on unix socket ${SOCKET_PATH}`);
  });

  // Cleanup socket on shutdown
  const cleanup = () => {
    try {
      if (fs.existsSync(SOCKET_PATH)) {
        fs.unlinkSync(SOCKET_PATH);
      }
    } catch (err) {
      console.warn(`Failed to cleanup socket ${SOCKET_PATH}:`, err);
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}