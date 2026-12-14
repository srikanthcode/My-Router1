# Known Limitations & External Dependencies

1. **Deployment Pending Authorization**: Local fixes (`main`) have not yet been pushed to Render/Vercel; live `https://www.prorouter.in` still serves the prior build until deployed.
2. **Razorpay International / Risk Checks**: Live `rzp_live_TDesBovNH5VpIY` merchant account currently has `international: null` (`international_transaction_not_allowed` on USD cards) and triggers provider-side `payment_risk_check_failed` on repeated ₹1 self-tests. USD checkout is gated off until Razorpay International is activated.
3. **Keyless / Community Provider Rate Limits**: `ovh-kepler` and `blockrun` free pools enforce upstream IP/concurrency rate limits (`429`), and `aihorde` depends on volunteer GPU queue times (`1.5s–30s+`). Dedicated paid/self-hosted GPU inference (vLLM/Ollama) is recommended for high-throughput SLAs.
4. **Stateless Responses API**: `previous_response_id` continuation returns an explicit `400 invalid_request`; clients should pass full conversation items in `input`.
