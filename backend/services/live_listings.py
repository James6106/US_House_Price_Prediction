"""Category A: Optional Live Real Estate Listings API adapter (env-configured only)."""

from __future__ import annotations

import os
from typing import Dict


def get_live_listings_status() -> Dict[str, object]:
    """
    Report whether a licensed live real estate listings API is configured via environment
    variables. Never fabricates or scrapes live listings when unconfigured.
    """
    api_key = os.getenv("REAL_ESTATE_API_KEY", "").strip()
    base_url = os.getenv("REAL_ESTATE_API_BASE_URL", "").strip()

    if not api_key or not base_url:
        return {
            "available": False,
            "provider": None,
            "message": (
                "No live property listings API key is configured. "
                "The application is operating on Category B (Genuine Historical Real Estate Data) "
                "and Category C (Machine Learning Price Predictions)."
            ),
        }

    return {
        "available": True,
        "provider": base_url,
        "message": "Live real estate listings API credentials configured.",
    }
