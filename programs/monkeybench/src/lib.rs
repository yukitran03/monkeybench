use anchor_lang::prelude::*;

declare_id!("3SBvwXxrG5HFr8rP5MavKcEjxtsMLXZJTiSvybmwV4La");

/// The committer wallet. It opens periods, settles hours, and its entrant is the house team.
#[cfg(not(feature = "local-test"))]
pub const ADMIN: Pubkey = pubkey!("2CLmCLbpvFqGYTxd9Dkv3CAEjwSJNu2qzWGzed2uHvRr");

/// LiteSVM tests sign as admin with the keypair whose 32-byte seed is `[7; 32]`.
#[cfg(feature = "local-test")]
pub const ADMIN: Pubkey = pubkey!("GmaDrppBC7P5ARKV8g3djiwP89vz1jLK23V2GBjuAEGB");

#[program]
pub mod monkeybench {}
