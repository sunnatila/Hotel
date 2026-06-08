"""Reception service configuration."""

from hotelos_shared.config import Settings as SharedSettings


class Settings(SharedSettings):
    """Reception settings — extends the shared settings with billing knobs."""

    SERVICE_NAME: str = "reception"
    PORT: int = 8001

    # --- Billing configuration ---------------------------------------------
    TAX_RATE: float = 0.12
    MINIBAR_FEE: float = 25.00
    PREMIUM_WIFI_FEE: float = 15.00
    LATE_CHECKOUT_RATE: float = 0.50  # fraction of one nightly rate


settings = Settings()
