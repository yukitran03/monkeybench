use anchor_lang::prelude::*;

#[error_code]
pub enum MonkeybenchError {
    #[msg("Hours start on a full UTC hour")]
    NotOnTheHour,
    #[msg("That hour has already started")]
    TooLate,
    #[msg("The hour is before the period's first hour")]
    BeforePeriodStart,
    #[msg("An hour can be settled only after its exit candle closes")]
    TooEarlyToSettle,
    #[msg("A name is 1 to 32 bytes of printable ASCII")]
    BadName,
    #[msg("This signer is not allowed to do that")]
    Unauthorized,
}
