from typing import Union
from fastapi import FastAPI, Request
from outbound.recovery import Recovery, recovery
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from outbound.analysis import Plan, analyze

app = FastAPI(title="Sales Brainy · Outbound Studio", version="1.0.0",
              docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def bounds(request: Request, call_next):
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdecimal() or len(size)>5 or int(size)>4096:
            return JSONResponse({"error":"Expected a JSON body up to 4096 bytes"}, status_code=413)
        if request.headers.get("content-type","").split(";")[0].strip() != "application/json":
            return JSONResponse({"error":"Expected application/json"}, status_code=415)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/outbound/", include_in_schema=False)
@app.get("/api/outbound", include_in_schema=False)
def schema():
    return app.openapi()


@app.post("/api/outbound", include_in_schema=False)
@app.post("/api/outbound/")
def forecast(plan: Union[Recovery, Plan]):
    """Run 10,000 seeded trials over eligible outbound touches."""
    if isinstance(plan, Recovery):
        try:
            return recovery(plan)
        except ValueError:
            return JSONResponse({"error": "Limits below baseline"}, status_code=422)
    return analyze(plan)


@app.exception_handler(RequestValidationError)
async def invalid_plan(request, exc):
    return JSONResponse({"error":"Invalid numeric plan parameters"}, status_code=422)
