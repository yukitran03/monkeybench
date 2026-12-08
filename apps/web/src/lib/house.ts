/**
 * The wallets of Monkeybench's own teams: sha256("mb1:house-agent:v1:" + variant ‖ committer
 * secret), registered on devnet on 7/12. A team is house by its wallet, never by its name, since
 * anyone can register a name starting with mb-.
 */
export const HOUSE_WALLETS: ReadonlySet<string> = new Set([
  "AbK1gRyULBhHWGzHmgHfkBYLiSKo9dhN9dpnWpnWhq1W", // mb-flow+mem
  "EQ6X9rMnc1hWpVBSdAgFGdUKpSshG4FgYA21vGNp39JC", // mb-flow-mem
  "6R97sK7ns5kGK4JhJFay2JWbSFcMV6yh7izXdLLnBE7q", // mb-safety+mem
  "GcKe1QwXYLxtVjPdyheTABei15KzzrKQkJ9ZBY7i36uH", // mb-safety-mem
  "BvooXWhVba9P3xiRHAzt7vwJWufSgRdTqVgDZTYdUjGz", // mb-momentum+mem
  "4FaekEvrtV5f1Ha7DsbRyZEL4gDPN4WhjF8Bgz3EKd45", // mb-momentum-mem
]);
