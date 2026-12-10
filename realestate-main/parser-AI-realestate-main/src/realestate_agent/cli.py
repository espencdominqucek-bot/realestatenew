import argparse
import json
from pathlib import Path

from .compliance import check_ad_text
from .discovery import rank_candidates
from .models import GroupCandidate


def main() -> None:
    parser = argparse.ArgumentParser(description="Инструменты проверки и ранжирования групп недвижимости")
    subparsers = parser.add_subparsers(dest="command", required=True)
    rank = subparsers.add_parser("rank", help="Ранжировать группы из подготовленного JSON-файла")
    rank.add_argument("file", type=Path)
    rank.add_argument("--country", required=True, help="ISO-код страны, например ES")
    rank.add_argument("--keywords", nargs="+", default=[])
    check = subparsers.add_parser("check-ad", help="Выполнить базовую проверку текста объявления")
    check.add_argument("file", type=Path)
    args = parser.parse_args()

    if args.command == "rank":
        data = json.loads(args.file.read_text(encoding="utf-8"))
        candidates = [GroupCandidate.from_dict(item) for item in data]
        results = rank_candidates(candidates, args.country, args.keywords)
        for score, candidate in results:
            print(f"{score}\t{candidate.platform}\t{candidate.title}\t{candidate.url}")
        if not results:
            print("Нет подходящих подтверждённых групп.")
    else:
        result = check_ad_text(args.file.read_text(encoding="utf-8"))
        print("Проверка пройдена." if result.ok else "Нужно проверить:")
        for issue in result.issues:
            print(f"- {issue}")


if __name__ == "__main__":
    main()
