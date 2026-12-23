"""Serve the SmartJunction classroom panel on the local computer."""

import argparse
import json
import shutil
import webbrowser
from contextlib import ExitStack, closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener

from flask import Flask, Response, jsonify, request, send_from_directory
from werkzeug.serving import make_server

from live_analysis import REGIONS, VideoAnalyzer, VideoError, container_format
from prepare_demo import PROJECT


HOST = "127.0.0.1"
PORT = 8765
PANEL = PROJECT / "panel"
NEXT_BUILD = PROJECT / "frontend" / "out"
NEXT_DEV_ORIGIN = "http://127.0.0.1:3000"


def create_app(analyzer):
    app = Flask(__name__, static_folder=None)
    app.config["TRUSTED_HOSTS"] = [HOST, "localhost"]
    analysis_lock = Lock()

    @app.after_request
    def allow_local_frontend(response):
        if request.path == "/api/analyze" and request.headers.get("Origin") == NEXT_DEV_ORIGIN:
            response.headers["Access-Control-Allow-Origin"] = NEXT_DEV_ORIGIN
            response.headers["Access-Control-Allow-Methods"] = "POST"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type"
            response.vary.add("Origin")
        return response

    @app.get("/")
    def index():
        directory = NEXT_BUILD if (NEXT_BUILD / "index.html").is_file() else PANEL
        return send_from_directory(directory, "index.html")

    @app.get("/_next/<path:name>")
    def next_assets(name):
        return send_from_directory(NEXT_BUILD / "_next", name)

    @app.get("/<path:name>")
    def panel_assets(name):
        return send_from_directory(PANEL, name)

    @app.get("/api/status")
    def status():
        return jsonify(service="SmartJunction")

    @app.get("/api/demo")
    def demo():
        manifest = PANEL / "data" / "analysis.js"
        if not manifest.is_file():
            return jsonify(message="Hazır demo verisi bulunamadı."), 404
        contents = manifest.read_text(encoding="utf-8")
        data = json.loads(contents.partition(" = ")[2].strip().removesuffix(";"))
        return jsonify(data)

    @app.post("/api/analyze")
    def analyze():
        origin = request.headers.get("Origin")
        if origin and origin not in (request.host_url.rstrip("/"), NEXT_DEV_ORIGIN):
            return jsonify(message="Analizi yerel SmartJunction panelinden başlatın."), 403
        if request.mimetype != "application/octet-stream" or not request.content_length:
            return jsonify(message="Analiz için bir video dosyası seçin."), 400
        region = request.args.get("region", "full")
        if region not in REGIONS:
            return jsonify(message="Geçerli bir sayım bölgesi seçin."), 400
        if not analysis_lock.acquire(blocking=False):
            return jsonify(message="Bir video işleniyor. Önce mevcut analizin bitmesini bekleyin."), 409

        with ExitStack() as resources:
            resources.callback(analysis_lock.release)
            header = request.stream.read(32)
            try:
                demuxer = container_format(header)
            except VideoError as error:
                return jsonify(message=str(error)), 415

            directory = resources.enter_context(TemporaryDirectory(prefix="smartjunction-upload-"))
            path = Path(directory) / f"source.{demuxer}"
            with path.open("wb") as video:
                video.write(header)
                shutil.copyfileobj(request.stream, video, length=1024 * 1024)

            def messages():
                try:
                    with closing(analyzer.analyze(path, demuxer, region)) as results:
                        for result in results:
                            yield json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"
                except VideoError as error:
                    yield json.dumps({"type": "error", "message": str(error)}, ensure_ascii=False) + "\n"
                except Exception:
                    app.logger.exception("Video analysis failed")
                    yield json.dumps({"type": "error", "message": "Analiz sırasında bir hata oluştu. Yeniden deneyin."}) + "\n"

            response = Response(messages(), content_type="application/x-ndjson; charset=utf-8")
            response.headers["Cache-Control"] = "no-store"
            response.call_on_close(resources.pop_all().close)
            return response

    return app


def panel_is_open(url):
    try:
        with build_opener(ProxyHandler({})).open(url + "/api/status", timeout=1) as response:
            return json.loads(response.read(256)).get("service") == "SmartJunction"
    except (URLError, OSError, ValueError, AttributeError):
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--open", action="store_true", help="Open the panel in the default browser.")
    args = parser.parse_args()
    url = f"http://{HOST}:{args.port}"

    if args.open and panel_is_open(url):
        webbrowser.open(url)
        return

    print("SmartJunction modeli hazırlanıyor…", flush=True)
    server = make_server(HOST, args.port, create_app(VideoAnalyzer()), threaded=True)
    print(f"Panel hazır: {url}  |  Kapatmak için Ctrl+C", flush=True)
    if args.open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
