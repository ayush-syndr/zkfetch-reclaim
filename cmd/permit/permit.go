package main

import (
	"context"
	"crypto/ecdsa"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math/big"
	"os"
	"time"

	"github.com/ethereum/go-ethereum"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/crypto"
	"github.com/ethereum/go-ethereum/ethclient"
)

type ERC20Permit struct {
	TokenAddress string
	OwnerAddress string
	Spender      string
	Value        *big.Int
	Nonce        *big.Int
	Deadline     *big.Int
	ChainID      *big.Int
	TokenName    string
	TokenVersion string
}

type PermitSignature struct {
	R        string `json:"r"`
	S        string `json:"s"`
	V        int    `json:"v"`
	Nonce    int64  `json:"nonce"`
	Deadline int64  `json:"deadline"`
}

func ERC20PermitDomainSeparator(name, version string, chainID *big.Int, verifyingContract common.Address) []byte {
	domainTypeHash := crypto.Keccak256Hash([]byte("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"))
	nameHash := crypto.Keccak256Hash([]byte(name))
	versionHash := crypto.Keccak256Hash([]byte(version))
	addressPadded := common.LeftPadBytes(verifyingContract.Bytes(), 32)

	domainSeparator := crypto.Keccak256Hash(
		domainTypeHash.Bytes(),
		nameHash.Bytes(),
		versionHash.Bytes(),
		common.BigToHash(chainID).Bytes(),
		addressPadded,
	)

	return domainSeparator.Bytes()
}

func GetPermitTypeHash() []byte {
	permitTypeString := "Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)"
	return crypto.Keccak256Hash([]byte(permitTypeString)).Bytes()
}

func EncodePermit(owner, spender common.Address, value, nonce, deadline *big.Int) []byte {
	permitTypeHash := GetPermitTypeHash()
	ownerPadded := common.LeftPadBytes(owner.Bytes(), 32)
	spenderPadded := common.LeftPadBytes(spender.Bytes(), 32)

	encoded := crypto.Keccak256Hash(
		permitTypeHash,
		ownerPadded,
		spenderPadded,
		common.BigToHash(value).Bytes(),
		common.BigToHash(nonce).Bytes(),
		common.BigToHash(deadline).Bytes(),
	).Bytes()

	return encoded
}

func SignPermit(
	privateKey *ecdsa.PrivateKey,
	tokenAddress common.Address,
	tokenName string,
	tokenVersion string,
	chainID *big.Int,
	owner common.Address,
	spender common.Address,
	value *big.Int,
	nonce *big.Int,
	deadline *big.Int,
) (r, s []byte, v byte, err error) {
	domainSeparator := ERC20PermitDomainSeparator(tokenName, tokenVersion, chainID, tokenAddress)
	permitHash := EncodePermit(owner, spender, value, nonce, deadline)
	messageHash := crypto.Keccak256Hash(
		[]byte{0x19, 0x01},
		domainSeparator,
		permitHash,
	)

	signature, err := crypto.Sign(messageHash.Bytes(), privateKey)
	if err != nil {
		return nil, nil, 0, fmt.Errorf("failed to sign: %w", err)
	}

	r = signature[:32]
	s = signature[32:64]
	v = signature[64]
	v = v + 27
	return r, s, v, nil
}

func GetTokenNonce(client *ethclient.Client, tokenAddress common.Address, owner common.Address) (*big.Int, error) {
	noncesSelector := []byte{0x7e, 0xce, 0xbe, 0x00}
	ownerPadded := common.LeftPadBytes(owner.Bytes(), 32)
	callData := append(noncesSelector, ownerPadded...)
	msg := ethereum.CallMsg{
		To:   &tokenAddress,
		Data: callData,
	}

	result, err := client.CallContract(context.Background(), msg, nil)
	if err != nil {
		return nil, fmt.Errorf("failed to call nonces: %w", err)
	}

	if len(result) == 0 {
		return nil, fmt.Errorf("empty result from nonces call")
	}

	nonce := new(big.Int).SetBytes(result)
	return nonce, nil
}

func main() {
	if len(os.Args) < 7 {
		fmt.Println("Usage: go run permit.go <rpc_url> <private_key> <token_address> <token_name> <spender_address> <amount> [chain_id] [nonce] [deadline]")
		fmt.Println("Example: go run permit.go https://eth.llamarpc.com 0x... 0x... USDC 0x... 1000000000 1")
		fmt.Println("Optional: chain_id (default: auto-detect), nonce (default: fetch from contract), deadline (default: 1 hour from now)")
		os.Exit(1)
	}

	rpcURL := os.Args[1]
	privateKeyHex := os.Args[2]
	tokenAddressHex := os.Args[3]
	tokenName := os.Args[4]
	spenderAddressHex := os.Args[5]
	amountStr := os.Args[6]

	chainID := big.NewInt(0)
	if len(os.Args) > 7 && os.Args[7] != "" {
		chainID.SetString(os.Args[7], 10)
	}

	privateKey, err := crypto.HexToECDSA(privateKeyHex[2:]) // Remove 0x prefix
	if err != nil {
		fmt.Printf("Error parsing private key: %v\n", err)
		os.Exit(1)
	}

	publicKey := privateKey.Public()
	publicKeyECDSA, ok := publicKey.(*ecdsa.PublicKey)
	if !ok {
		fmt.Println("Error casting public key")
		os.Exit(1)
	}
	ownerAddress := crypto.PubkeyToAddress(*publicKeyECDSA)

	tokenAddress := common.HexToAddress(tokenAddressHex)
	spenderAddress := common.HexToAddress(spenderAddressHex)

	amount := new(big.Int)
	amount.SetString(amountStr, 10)

	client, err := ethclient.Dial(rpcURL)
	if err != nil {
		fmt.Printf("Error connecting to Ethereum node: %v\n", err)
		os.Exit(1)
	}
	defer client.Close()

	var nonce *big.Int
	if len(os.Args) > 8 && os.Args[8] != "" {
		nonce = new(big.Int)
		nonce.SetString(os.Args[8], 10)
		fmt.Printf("Using provided nonce: %s\n", nonce.String())
	} else {
		fmt.Println("Fetching token nonce from contract...")
		nonce, err = GetTokenNonce(client, tokenAddress, ownerAddress)
		if err != nil {
			fmt.Printf("Warning: Could not fetch nonce from contract, using 0: %v\n", err)
			nonce = big.NewInt(0)
		} else {
			fmt.Printf("Fetched nonce: %s\n", nonce.String())
		}
	}

	var deadline *big.Int
	if len(os.Args) > 9 && os.Args[9] != "" {
		deadline = new(big.Int)
		deadline.SetString(os.Args[9], 10)
		fmt.Printf("Using provided deadline: %s\n", deadline.String())
	} else {
		deadline = big.NewInt(time.Now().Add(1 * time.Hour).Unix())
		fmt.Printf("Using default deadline (1 hour from now): %s\n", deadline.String())
	}

	if chainID.Cmp(big.NewInt(0)) == 0 {
		networkChainID, err := client.NetworkID(context.Background())
		if err != nil {
			fmt.Printf("Error getting network ID: %v\n", err)
			os.Exit(1)
		}
		chainID = networkChainID
	}

	tokenVersion := "1"

	fmt.Println("Signing permit...")
	r, s, v, err := SignPermit(
		privateKey,
		tokenAddress,
		tokenName,
		tokenVersion,
		chainID,
		ownerAddress,
		spenderAddress,
		amount,
		nonce,
		deadline,
	)
	if err != nil {
		fmt.Printf("Error signing permit: %v\n", err)
		os.Exit(1)
	}

	vRecovery := int(v - 27)
	if v >= 35 {
		chainIDTimes2 := new(big.Int).Mul(chainID, big.NewInt(2))
		vRecovery = int(v) - 35 - int(chainIDTimes2.Int64())
	}

	if vRecovery < 0 {
		vRecovery = 0
	} else if vRecovery > 1 {
		vRecovery = 1
	}

	permitSig := PermitSignature{
		R:        "0x" + hex.EncodeToString(r),
		S:        "0x" + hex.EncodeToString(s),
		V:        vRecovery,
		Nonce:    nonce.Int64(),
		Deadline: deadline.Int64(),
	}

	output, err := json.MarshalIndent(permitSig, "", "  ")
	if err != nil {
		fmt.Printf("Error marshaling JSON: %v\n", err)
		os.Exit(1)
	}

	fmt.Println("\n=== Permit Signature ===")
	fmt.Println(string(output))
	fmt.Println("\n=== Individual Values ===")
	fmt.Printf("r: %s\n", permitSig.R)
	fmt.Printf("s: %s\n", permitSig.S)
	fmt.Printf("v: %d\n", permitSig.V)
	fmt.Printf("nonce: %d\n", permitSig.Nonce)
	fmt.Printf("deadline: %d\n", permitSig.Deadline)
}
