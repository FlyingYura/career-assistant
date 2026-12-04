import os
import threading
import webbrowser

import uvicorn

from app import config


def main() -> None:
    url = f"http://{config.HOST}:{config.PORT}"
    print(f"Career Copilot API is starting on {url}  (LM Studio: {config.LMSTUDIO_URL})")
    print("Open the UI with:  cd frontend  &&  npm run dev")
    if os.getenv("OPEN_BROWSER"):
        threading.Timer(1.5, lambda: webbrowser.open(url)).start()
    uvicorn.run("app.server:app", host=config.HOST, port=config.PORT, log_level="info")


if __name__ == "__main__":
    main()
