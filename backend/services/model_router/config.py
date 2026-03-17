from __future__ import annotations

"""
Model router configuration for General Domain (Phase 2 – Sprint 6, TASK 2.4.2).

This provides a small, typed registry of available models and their allowed
query types / user tiers. It is intentionally simple and environment-driven,
not a full dynamic YAML system.
"""

from dataclasses import dataclass
from typing import List, Literal

QueryType = Literal["simple", "reasoning", "coding"]


@dataclass
class ModelConfig:
    name: str
    query_types: List[QueryType]
    user_tiers: List[str]


def default_model_registry() -> List[ModelConfig]:
    """
    Default model registry for Phase 2 General Domain router.
    """
    return [
        ModelConfig(
            name="llama-3.3-70b",
            query_types=["simple", "coding"],
            user_tiers=["free", "pro", "enterprise"],
        ),
        ModelConfig(
            name="deepseek-r1",
            query_types=["reasoning"],
            user_tiers=["pro", "enterprise"],
        ),
    ]


def load_model_registry() -> List[ModelConfig]:
    """
    Load model registry.

    For now this just returns the built-in defaults, but this function is the
    extension point for reading from external config in future phases.
    """
    return default_model_registry()

