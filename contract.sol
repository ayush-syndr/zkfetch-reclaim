// SPDX-License-Identifier: MIT
pragma solidity ^0.8.4;

// import "@reclaimprotocol/verifier-solidity-sdk/contracts/Reclaim.sol";
// import "@reclaimprotocol/verifier-solidity-sdk/contracts/Addresses.sol";

library Claims {
	/** Data required to describe a claim */
	struct CompleteClaimData {
		bytes32 identifier;
		address owner;
		uint32 timestampS;
		uint32 epoch;
	}

	struct ClaimInfo {
		string provider;
		string parameters;
		string context;
	}

	/** Claim with signatures & signer */
	struct SignedClaim {
		CompleteClaimData claim;
		bytes signatures;
	}

}

interface IReclaim {
    struct Proof {
		Claims.ClaimInfo claimInfo;
		Claims.SignedClaim signedClaim;
	}
    function verifyProof(Proof memory proof) external view returns (bool);
} 

contract A {
    address public reclaim = 0xAe94FB09711e1c6B057853a515483792d8e474d0;
    // function test(IReclaim.Proof memory proof) public view returns(bool) {
    //     return IReclaim(reclaim).verifyProof(proof);
    // }

    function test(
        string memory provider,
        string memory parameters,
        string memory context,
        bytes32 identifier,
        address owner,
        uint32 timestampS,
        uint32 epoch,
        bytes memory signatures
    ) public view returns (bool) {
        // Construct nested structs step by step
        Claims.ClaimInfo memory claimInfo = Claims.ClaimInfo({
            provider: provider,
            parameters: parameters,
            context: context
        });

        Claims.CompleteClaimData memory completeClaim = Claims.CompleteClaimData({
            identifier: identifier,
            owner: owner,
            timestampS: timestampS,
            epoch: epoch
        });

        Claims.SignedClaim memory signedClaim = Claims.SignedClaim({
            claim: completeClaim,
            signatures: signatures
        });

        IReclaim.Proof memory proof = IReclaim.Proof({
            claimInfo: claimInfo,
            signedClaim: signedClaim
        });

        return IReclaim(reclaim).verifyProof(proof);
    }
}