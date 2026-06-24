from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path

from rapidocr_onnxruntime import RapidOCR


def natural_page_key(path: Path) -> int:
    return int(path.stem.rsplit("-", 1)[-1])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--slug", required=True)
    parser.add_argument("--poppler", required=True)
    parser.add_argument("--assets-root", default="assets/papers")
    parser.add_argument("--ocr-root", default="tmp/pdfs/ocr")
    parser.add_argument("--dpi", type=int, default=160)
    args = parser.parse_args()

    input_path = Path(args.input).resolve()
    assets_dir = Path(args.assets_root).resolve() / args.slug
    ocr_dir = Path(args.ocr_root).resolve()
    assets_dir.mkdir(parents=True, exist_ok=True)
    ocr_dir.mkdir(parents=True, exist_ok=True)

    prefix = assets_dir / "page"
    if not list(assets_dir.glob("page-*.jpg")):
        subprocess.run(
            [
                args.poppler,
                "-jpeg",
                "-jpegopt",
                "quality=88",
                "-r",
                str(args.dpi),
                str(input_path),
                str(prefix),
            ],
            check=True,
        )

    engine = RapidOCR()
    pages = []
    image_paths = sorted(assets_dir.glob("page-*.jpg"), key=natural_page_key)
    for page_number, image_path in enumerate(image_paths, start=1):
        result, _ = engine(str(image_path))
        lines = []
        for box, text, score in result or []:
            x = min(point[0] for point in box)
            y = min(point[1] for point in box)
            lines.append(
                {
                    "x": round(float(x), 2),
                    "y": round(float(y), 2),
                    "text": text,
                    "confidence": round(float(score), 4),
                }
            )
        lines.sort(key=lambda item: (item["y"], item["x"]))
        pages.append(
            {
                "page": page_number,
                "image": f"assets/papers/{args.slug}/{image_path.name}",
                "lines": lines,
                "text": "\n".join(item["text"] for item in lines),
            }
        )
        print(f"{args.slug}: OCR page {page_number}/{len(image_paths)}", flush=True)

    output_path = ocr_dir / f"{args.slug}.json"
    output_path.write_text(
        json.dumps(
            {
                "slug": args.slug,
                "source": input_path.name,
                "pageCount": len(pages),
                "pages": pages,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(output_path)


if __name__ == "__main__":
    main()
