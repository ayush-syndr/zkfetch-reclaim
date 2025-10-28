// import { ReclaimClient } from '@reclaimprotocol/zk-fetch';
const { transformForOnchain, verifyProof, Proof } = require('@reclaimprotocol/js-sdk');
const ReclaimClient = require('@reclaimprotocol/zk-fetch').ReclaimClient;
const dotenv = require('dotenv');
dotenv.config();

// Initialize the ReclaimClient with the app id and app secret (you can get these from the Reclaim dashboard - https://dev.reclaimprotocol.org/) 
const reclaimClient = new ReclaimClient(process.env.APP_ID, process.env.APP_SECRET);

const main = async () => {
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
      
        // console.log(proof);

        
        // Verify the proof
        const isValid = await verifyProof(proof);

        console.log(isValid);

        // Transform the proof data to be used on-chain (for the contract)
         const proofData = await transformForOnchain(proof);
         console.log(proofData);
        // return res.status(200).json({ transformedProof: proofData, proof });
    }
    catch(e){
        console.log(e);
        // return res.status(500).send(e);
    }
}

main();