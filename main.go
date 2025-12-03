package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"time"
)

// ProofResponse represents the response structure from the /generateProof endpoint
type ProofResponse struct {
	TransformedProof struct {
		ClaimInfo struct {
			Context    string `json:"context"`
			Parameters string `json:"parameters"`
			Provider   string `json:"provider"`
		} `json:"claimInfo"`
		SignedClaim struct {
			Claim struct {
				Epoch      int    `json:"epoch"`
				Identifier string `json:"identifier"`
				Owner      string `json:"owner"`
				TimestampS int64  `json:"timestampS"`
			} `json:"claim"`
			Signatures []string `json:"signatures"`
		} `json:"signedClaim"`
	} `json:"transformedProof"`
	Proof json.RawMessage `json:"proof"` // Using RawMessage to handle dynamic structure
}

type RpcResponse struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id"`
	Result  string `json:"result"`
	Error   any    `json:"error"`
}

func main() {
	socketPath := "/tmp/zkfetch.sock"
	baseURL := "http://unix"

	// Wait for socket to be available (for Docker orchestration)
	fmt.Println("Waiting for socket to be available...")
	maxWait := 30 * time.Second
	waitInterval := 500 * time.Millisecond
	startTime := time.Now()
	for {
		if _, err := os.Stat(socketPath); err == nil {
			fmt.Println("Socket found!")
			break
		}
		if time.Since(startTime) > maxWait {
			fmt.Printf("Error: Socket %s not found after %v\n", socketPath, maxWait)
			os.Exit(1)
		}
		time.Sleep(waitInterval)
	}

	// HTTP client over Unix domain socket with timeout
	transport := &http.Transport{
		DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			return net.DialTimeout("unix", socketPath, 10*time.Second)
		},
	}
	client := &http.Client{
		Transport: transport,
		Timeout:   60 * time.Second, // 60 second timeout for proof generation
	}

	fmt.Println("=== ZK-Fetch Client Demo ===")
	fmt.Println()
	// 1. Test root endpoint
	fmt.Println("1. Testing root endpoint...")
	rootResp, err := makeRequest(client, "GET", baseURL+"/", nil)
	if err != nil {
		fmt.Printf("Error: %v\n", err)
		return
	}
	fmt.Printf("Response: %s\n\n", rootResp)

	// 2. Call geth rpc via express proxy
	fmt.Println("2. Querying block number via Geth JSON-RPC...")
	rpcRespStr, err := makeRequest(client, "GET", baseURL+"/getBlockNumber", nil)
	if err != nil {
		fmt.Printf("Error: %v\n", err)
		return
	}
	var rpcResp RpcResponse
	if err := json.Unmarshal([]byte(rpcRespStr), &rpcResp); err != nil {
		fmt.Printf("Error parsing RPC JSON: %v\n", err)
		fmt.Printf("Raw response: %s\n", rpcRespStr)
		return
	}
	fmt.Printf("Block number (hex): %s\n\n", rpcResp.Result)

	// 3. Generate proof
	fmt.Println("3. Generating proof...")
	proofResp, err := makeRequest(client, "GET", baseURL+"/generateProof", nil)
	if err != nil {
		fmt.Printf("Error: %v\n", err)
		return
	}

	// Parse the proof response
	var proofData ProofResponse
	if err := json.Unmarshal([]byte(proofResp), &proofData); err != nil {
		fmt.Printf("Error parsing JSON: %v\n", err)
		fmt.Printf("Raw response: %s\n", proofResp)
		return
	}

	fmt.Println("✓ Proof generated successfully!")
	fmt.Printf("\nProof Details:\n")
	fmt.Printf("  Provider: %s\n", proofData.TransformedProof.ClaimInfo.Provider)
	fmt.Printf("  Identifier: %s\n", proofData.TransformedProof.SignedClaim.Claim.Identifier)
	fmt.Printf("  Owner: %s\n", proofData.TransformedProof.SignedClaim.Claim.Owner)
	fmt.Printf("  Timestamp: %d\n", proofData.TransformedProof.SignedClaim.Claim.TimestampS)
	fmt.Printf("  Signatures: %d signature(s)\n", len(proofData.TransformedProof.SignedClaim.Signatures))

	// Print context data if available
	// if proofData.TransformedProof.ClaimInfo.Context != "" {
	// 	fmt.Printf("\nContext:\n  %s\n", proofData.TransformedProof.ClaimInfo.Context)
	// }

	// Build Remix-ready JSON object
	type RemixProof struct {
		ClaimInfo struct {
			Provider   string `json:"provider"`
			Parameters string `json:"parameters"`
			Context    string `json:"context"`
		} `json:"claimInfo"`
		SignedClaim struct {
			Claim struct {
				Identifier string `json:"identifier"` // 0x + 64 hex
				Owner      string `json:"owner"`      // 0x + 40 hex
				TimestampS uint32 `json:"timestampS"`
				Epoch      uint32 `json:"epoch"`
			} `json:"claim"`
			Signatures []string `json:"signatures"` // array of 0x-hex
		} `json:"signedClaim"`
	}

	var remix RemixProof
	remix.ClaimInfo.Provider = proofData.TransformedProof.ClaimInfo.Provider
	remix.ClaimInfo.Parameters = proofData.TransformedProof.ClaimInfo.Parameters
	remix.ClaimInfo.Context = proofData.TransformedProof.ClaimInfo.Context

	remix.SignedClaim.Claim.Identifier = proofData.TransformedProof.SignedClaim.Claim.Identifier
	remix.SignedClaim.Claim.Owner = proofData.TransformedProof.SignedClaim.Claim.Owner
	remix.SignedClaim.Claim.TimestampS = uint32(proofData.TransformedProof.SignedClaim.Claim.TimestampS)
	remix.SignedClaim.Claim.Epoch = uint32(proofData.TransformedProof.SignedClaim.Claim.Epoch)
	remix.SignedClaim.Signatures = proofData.TransformedProof.SignedClaim.Signatures

	b, err := json.MarshalIndent(remix, "", "  ")
	if err != nil {
		fmt.Printf("Error making Remix JSON: %v\n", err)
		return
	}

	fmt.Println("\n=== Remix JSON (paste into test(proof) with JSON input enabled) ===")
	fmt.Println(string(b))

	fmt.Println("\n=== Request Complete ===")
}

// makeRequest performs an HTTP request and returns the response body as a string
func makeRequest(client *http.Client, method, url string, body io.Reader) (string, error) {
	req, err := http.NewRequest(method, url, body)
	if err != nil {
		return "", fmt.Errorf("failed to create request: %w", err)
	}
	// For UDS, ensure a Host is set (some frameworks expect it). Using 'localhost'.
	if req.Host == "" {
		req.Host = "localhost"
	}

	resp, err := client.Do(req)
	if err != nil {
		return "", fmt.Errorf("request failed: %w", err)
	}
	defer resp.Body.Close()

	respBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return "", fmt.Errorf("failed to read response: %w", err)
	}

	if resp.StatusCode >= 400 {
		return "", fmt.Errorf("HTTP error %d: %s", resp.StatusCode, string(respBody))
	}

	return string(respBody), nil
}
