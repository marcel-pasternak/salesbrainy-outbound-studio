"""Serve the static UI and simulation API on the same origin."""
from fastapi.responses import FileResponse
from api.outbound import app


@app.get("/", include_in_schema=False)
def home():
    return FileResponse("index.html")


def static(asset):
    def send():
        return FileResponse(asset)
    return send


for asset in ("app.js", "engine.js", "style.css"):
    app.add_api_route("/" + asset, static(asset), methods=["GET"], include_in_schema=False)
