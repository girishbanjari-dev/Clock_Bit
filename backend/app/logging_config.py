"""Makes the app's own log messages visible next to the server's."""

import logging


def configure_logging(debug: bool) -> None:
    """Print messages from the ``app`` package, with the time and where they come from."""
    logger = logging.getLogger("app")
    if logger.handlers:
        return
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s: %(message)s", "%H:%M:%S"))
    logger.addHandler(handler)
    logger.setLevel(logging.DEBUG if debug else logging.INFO)
    logger.propagate = False
