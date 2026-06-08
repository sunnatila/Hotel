"""Pytest configuration for the hotelos-shared test suite."""

import sys
from pathlib import Path

# Allow the tests to run even when the package has not been installed.
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
