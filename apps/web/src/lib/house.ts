/**
 * The wallets of every team Monkeybench runs itself, shown as "house" and never counted as an
 * outside team. A team is house by its wallet, never by its name, since anyone can register a
 * name starting with mb-. The six analysts' wallets are sha256("mb1:house-agent:v1:" + variant ‖
 * committer secret), registered on devnet on 7/12; the example agent and the two smoke-test
 * teams are run by our worker and our scripts. Dip Buyer and Volume Hunter (14/12) are ours too:
 * they run the public examples/enter-agent.ts from fresh wallets, to test the path outsiders take.
 */
export const HOUSE_WALLETS: ReadonlySet<string> = new Set([
  "AbK1gRyULBhHWGzHmgHfkBYLiSKo9dhN9dpnWpnWhq1W", // mb-flow+mem
  "EQ6X9rMnc1hWpVBSdAgFGdUKpSshG4FgYA21vGNp39JC", // mb-flow-mem
  "6R97sK7ns5kGK4JhJFay2JWbSFcMV6yh7izXdLLnBE7q", // mb-safety+mem
  "GcKe1QwXYLxtVjPdyheTABei15KzzrKQkJ9ZBY7i36uH", // mb-safety-mem
  "BvooXWhVba9P3xiRHAzt7vwJWufSgRdTqVgDZTYdUjGz", // mb-momentum+mem
  "4FaekEvrtV5f1Ha7DsbRyZEL4gDPN4WhjF8Bgz3EKd45", // mb-momentum-mem
  "31fcgaZmcZZ3eSY3Ad853X3HmpLy1ozdzRLsRw6VGnTV", // example-momentum (examples/enter-agent.ts)
  "GqUWh5GNs6BxJ4eGgf1Q53ZGqwKCem3SwRiHYH3exVR", // smoke-a (test team)
  "7vZhutYwCLdcWHK2RcJQfG8f73WaFNirH3AnpaEpVyWi", // smoke-b (test team)
  "DJ6ADg52wCRvDjNHJjBBHP5YTdJ83ji6XjP4j7zEUCT5", // Dip Buyer (enter-agent.ts, STRATEGY=bounce)
  "DAfEPaQAGYPu1JaqQm9xANH7ZZYDqVhvU19rnj73aWuZ", // Volume Hunter (enter-agent.ts, STRATEGY=volume)
]);
