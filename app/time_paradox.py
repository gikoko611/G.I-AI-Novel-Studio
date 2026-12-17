import html
import os
import re
import uuid
import zipfile
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .config import AI_PROVIDER, AI_MODEL, GEMINI_MODEL, OUTPUT_DIR
from .db import connect, now, novel_with_chapters

router = APIRouter()
ROOT = Path(__file__).resolve().parent.parent
PROJECT_DIR = ROOT / "books" / "time-paradox"
CONTEXT_TABLE_READY = False


class ContinuityUpdate(BaseModel):
    timeline: str = Field(min_length=1, max_length=50000)
    character_memory: str = Field(min_length=1, max_length=50000)


class TimeParadoxCreate(BaseModel):
    title: str = Field(default="TIME PARADOX", min_length=1, max_length=200)
    provider: Literal["openai_compatible", "gemini"] | None = None
    model: Optional[str] = Field(default=None, max_length=200)


def _read_canon():
    names = {
        "story_bible": "STORY_BIBLE.md",
        "chapter_outline": "CHAPTER_OUTLINE.md",
        "timeline": "TIMELINE_PARADOX_LEDGER.md",
        "character_memory": "CHARACTER_MEMORY.md",
    }
    missing = [name for name in names.values() if not (PROJECT_DIR / name).is_file()]
    if missing:
        raise HTTPException(500, "TIME PARADOX canon files missing: " + ", ".join(missing))
    return {key: (PROJECT_DIR / name).read_text(encoding="utf-8") for key, name in names.items()}


def _seed_batch_one():
    batch_path = PROJECT_DIR / "BATCH_001.md"
    if not batch_path.is_file():
        raise HTTPException(500, "BATCH_001.md မတွေ့ပါ။")
    chapters = []
    current_title = None
    body = []
    for line in batch_path.read_text(encoding="utf-8").splitlines():
        if line.startswith("## အခန်း "):
            if current_title is not None:
                chapters.append((current_title, "\n".join(body).strip()))
            current_title = line[3:].strip()
            body = []
        elif current_title is not None:
            if line.startswith("*Batch 001"):
                break
            body.append(line)
    if current_title is not None:
        chapters.append((current_title, "\n".join(body).strip()))
    if len(chapters) != 5 or any(not chapter_text for _, chapter_text in chapters):
        raise HTTPException(500, "BATCH_001.md မှ အခန်း ၅ ခန်းကို မှန်ကန်စွာ parse မလုပ်နိုင်ပါ။")
    return chapters


def _ensure_context_table():
    global CONTEXT_TABLE_READY
    if CONTEXT_TABLE_READY:
        return
    with connect() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS novel_project_context (
                novel_id TEXT PRIMARY KEY,
                project_key TEXT NOT NULL,
                story_bible TEXT NOT NULL,
                chapter_outline TEXT NOT NULL,
                timeline TEXT NOT NULL,
                character_memory TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
    CONTEXT_TABLE_READY = True



def append_chapter_progress(timeline, chapter_no, chapter_title):
    """Append a deterministic completion marker without inventing story canon."""
    marker = "## AUTO-GENERATED CHAPTER PROGRESS"
    entry = f"- Chapter {int(chapter_no)}: {str(chapter_title).strip()[:250]} — completed."
    if entry in timeline:
        return timeline
    if marker in timeline:
        return timeline.rstrip() + "\n" + entry + "\n"
    return timeline.rstrip() + "\n\n" + marker + "\n" + entry + "\n"



def sync_chapter_progress(timeline, chapters):
    """Reconcile the timeline's generated progress section with saved chapter rows."""
    result = timeline
    for chapter in sorted(chapters, key=lambda item: int(item["chapter_no"])):
        result = append_chapter_progress(
            result, chapter["chapter_no"], chapter.get("title", "")
        )
    return result

def record_chapter_progress(novel_id, chapter_no, chapter_title):
    """Keep the project timeline in sync; character facts remain human-reviewed."""
    _ensure_context_table()
    with connect() as con:
        row = con.execute(
            "SELECT timeline FROM novel_project_context WHERE novel_id=? AND project_key=?",
            (novel_id, "time-paradox")
        ).fetchone()
        if not row:
            return False
        updated = append_chapter_progress(row["timeline"], chapter_no, chapter_title)
        if updated != row["timeline"]:
            con.execute(
                "UPDATE novel_project_context SET timeline=?,updated_at=? WHERE novel_id=?",
                (updated, now(), novel_id)
            )
    return True

def project_context_for_novel(novel_id):
    if not novel_id:
        return ""
    _ensure_context_table()
    with connect() as con:
        row = con.execute(
            "SELECT * FROM novel_project_context WHERE novel_id=?", (novel_id,)
        ).fetchone()
    if not row:
        return ""
    return (
        "\n[STORY BIBLE]\n" + row["story_bible"] +
        "\n[CHAPTER OUTLINE]\n" + row["chapter_outline"] +
        "\n[TIMELINE / PARADOX LEDGER]\n" + row["timeline"] +
        "\n[CHARACTER MEMORY]\n" + row["character_memory"]
    )


@router.get("/api/projects/time-paradox")
def get_time_paradox_project():
    canon = _read_canon()
    return {
        "project_key": "time-paradox",
        "title": "TIME PARADOX",
        "target_chapters": 120,
        "target_pages": {"min": 300, "max": 400},
        "batch_size": 5,
        "canon_files": {key: len(value) for key, value in canon.items()},
        "ready": True,
    }


@router.post("/api/projects/time-paradox/create", status_code=201)
def create_time_paradox_novel(payload: TimeParadoxCreate):
    canon = _read_canon()
    seed_chapters = _seed_batch_one()
    _ensure_context_table()
    novel_id = str(uuid.uuid4())
    provider = payload.provider or AI_PROVIDER
    model = payload.model or (GEMINI_MODEL if provider == "gemini" else AI_MODEL)
    idea = (
        "TIME PARADOX: Multiverse time-travel science fiction and military thriller. "
        "Balanced science and speculative fiction. Soldier protagonist. Open ending. "
        "Write polished, natural Burmese literary prose. Follow the attached project canon."
    )
    timestamp = now()
    with connect() as con:
        con.execute("""
            INSERT INTO novels(
                id,title,idea,genre,target_chapters,provider,model,status,
                next_chapter,created_at,updated_at
            ) VALUES(?,?,?,?,?,?,?,'ready',6,?,?)
        """, (
            novel_id, payload.title.strip(), idea, "multiverse science fiction",
            120, provider, model, timestamp, timestamp
        ))
        con.execute("""
            INSERT INTO novel_project_context(
                novel_id,project_key,story_bible,chapter_outline,timeline,
                character_memory,updated_at
            ) VALUES(?,?,?,?,?,?,?)
        """, (
            novel_id, "time-paradox", canon["story_bible"],
            canon["chapter_outline"], canon["timeline"],
            canon["character_memory"], timestamp
        ))
        for chapter_no, (chapter_title, chapter_content) in enumerate(seed_chapters, 1):
            con.execute("""
                INSERT INTO chapters(novel_id,chapter_no,title,content,status,created_at)
                VALUES(?,?,?,?,'completed',?)
            """, (novel_id, chapter_no, chapter_title, chapter_content, timestamp))
    return {
        "project_key": "time-paradox",
        "novel": novel_with_chapters(novel_id),
        "batch_size": 5,
        "next_action": "/api/novels/" + novel_id + "/generate",
    }


@router.put("/api/projects/{novel_id}/continuity")
def update_project_continuity(novel_id: str, payload: ContinuityUpdate):
    novel = novel_with_chapters(novel_id)
    if not novel:
        raise HTTPException(404, "Novel မတွေ့ပါ။")
    _ensure_context_table()
    with connect() as con:
        result = con.execute(
            "UPDATE novel_project_context SET timeline=?,character_memory=?,updated_at=? "
            "WHERE novel_id=? AND project_key=?",
            (payload.timeline, payload.character_memory, now(), novel_id, "time-paradox")
        )
        if result.rowcount == 0:
            raise HTTPException(404, "TIME PARADOX project context မတွေ့ပါ။")
    return {"ok": True, "updated": ["timeline", "character_memory"]}


@router.post("/api/projects/{novel_id}/continuity/check")
def check_project_continuity(novel_id: str):
    novel = novel_with_chapters(novel_id)
    if not novel:
        raise HTTPException(404, "Novel မတွေ့ပါ။")
    _ensure_context_table()
    with connect() as con:
        row = con.execute(
            "SELECT project_key FROM novel_project_context WHERE novel_id=?", (novel_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "ဤဝတ္ထုတွင် project canon မရှိပါ။")
    chapters = novel["chapters"]
    numbers = [int(ch["chapter_no"]) for ch in chapters]
    duplicate_numbers = sorted({n for n in numbers if numbers.count(n) > 1})
    duplicate_titles = sorted({
        title for title in [str(ch["title"]).strip() for ch in chapters]
        if title and sum(1 for ch in chapters if str(ch["title"]).strip() == title) > 1
    })
    missing_numbers = [n for n in range(1, max(numbers, default=0) + 1) if n not in set(numbers)]
    short_chapters = [
        int(ch["chapter_no"]) for ch in chapters
        if len((ch["content"] or "").strip()) < 1200
    ]
    issues = []
    if duplicate_numbers: issues.append({"type": "duplicate_chapter_numbers", "chapters": duplicate_numbers})
    if duplicate_titles: issues.append({"type": "duplicate_titles", "titles": duplicate_titles})
    if missing_numbers: issues.append({"type": "missing_chapters", "chapters": missing_numbers})
    if short_chapters: issues.append({"type": "short_chapters_review", "chapters": short_chapters})
    return {
        "ok": not any(issue["type"] != "short_chapters_review" for issue in issues),
        "check_type": "structural_only_not_semantic_fact_check",
        "completed_chapters": len(chapters),
        "next_chapter": novel["next_chapter"],
        "issues": issues,
        "note": "ဇာတ်ကွက်၊ timeline နှင့် character motivation ဆိုင်ရာ အဓိပ္ပာယ်ပိုင်း continuity ကို လူဖတ်ရှုစစ်ဆေးရန် လိုအပ်သည်။"
    }



@router.post("/api/projects/{novel_id}/continuity/sync")
def sync_project_continuity(novel_id: str):
    novel = novel_with_chapters(novel_id)
    if not novel:
        raise HTTPException(404, "Novel မတွေ့ပါ။")
    _ensure_context_table()
    with connect() as con:
        row = con.execute(
            "SELECT timeline FROM novel_project_context WHERE novel_id=? AND project_key=?",
            (novel_id, "time-paradox")
        ).fetchone()
        if not row:
            raise HTTPException(404, "TIME PARADOX project context မတွေ့ပါ။")
        updated = sync_chapter_progress(row["timeline"], novel["chapters"])
        if updated != row["timeline"]:
            con.execute(
                "UPDATE novel_project_context SET timeline=?,updated_at=? WHERE novel_id=?",
                (updated, now(), novel_id)
            )
    return {
        "ok": True,
        "synced_chapters": len(novel["chapters"]),
        "next_chapter": novel["next_chapter"],
        "message": "Saved chapter progress reconciled with the Timeline."
    }


@router.get("/api/projects/{novel_id}/continuity")
def get_project_continuity(novel_id: str):
    novel = novel_with_chapters(novel_id)
    if not novel:
        raise HTTPException(404, "Novel မတွေ့ပါ။")
    _ensure_context_table()
    with connect() as con:
        row = con.execute(
            "SELECT project_key,timeline,character_memory,updated_at "
            "FROM novel_project_context WHERE novel_id=?", (novel_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "ဤဝတ္ထုတွင် project canon မရှိပါ။")
    return {
        "project_key": row["project_key"],
        "timeline": row["timeline"],
        "character_memory": row["character_memory"],
        "completed_chapters": novel["completed_chapters"],
        "next_chapter": novel["next_chapter"],
        "updated_at": row["updated_at"],
    }


def _safe_filename(title, extension):
    slug = re.sub(r"[^A-Za-z0-9_-]+", "-", title).strip("-") or "novel"
    return slug + "." + extension


def _make_pdf(novel, path):
    from reportlab.lib.pagesizes import A5
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
    from reportlab.lib.units import mm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak
    from reportlab.lib import colors

    font_path = os.getenv("MYANMAR_FONT_PATH", "").strip()
    if not font_path or not Path(font_path).is_file():
        raise HTTPException(
            501,
            "PDF အတွက် MYANMAR_FONT_PATH တွင် Myanmar TTF font path သတ်မှတ်ပါ။ "
            "မြန်မာစာ shaping ကို sample PDF ဖြင့် စစ်ဆေးရန်လိုသည်။"
        )
    pdfmetrics.registerFont(TTFont("Myanmar", font_path))
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "MyanmarTitle", parent=styles["Title"], fontName="Myanmar",
        fontSize=19, leading=27, alignment=TA_CENTER,
        textColor=colors.HexColor("#9A762D"), spaceAfter=18
    )
    chapter_style = ParagraphStyle(
        "MyanmarChapter", parent=styles["Heading2"], fontName="Myanmar",
        fontSize=14, leading=21, spaceBefore=12, spaceAfter=12
    )
    body_style = ParagraphStyle(
        "MyanmarBody", parent=styles["BodyText"], fontName="Myanmar",
        fontSize=10.5, leading=18, alignment=TA_JUSTIFY, spaceAfter=7
    )
    story = [Paragraph(html.escape(novel["title"]), title_style), Spacer(1, 8 * mm)]
    for index, chapter in enumerate(novel["chapters"]):
        if index:
            story.append(PageBreak())
        story.append(Paragraph(html.escape(chapter["title"]), chapter_style))
        for para in (chapter["content"] or "").split("\n"):
            if para.strip():
                story.append(Paragraph(html.escape(para.strip()), body_style))
                story.append(Spacer(1, 2 * mm))
    doc = SimpleDocTemplate(
        str(path), pagesize=A5, rightMargin=18 * mm, leftMargin=18 * mm,
        topMargin=18 * mm, bottomMargin=18 * mm,
        title=novel["title"], author="G.I AI Novel Studio"
    )
    doc.build(story)


def _make_docx(novel, path):
    from docx import Document
    from docx.shared import Mm, Pt

    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = Mm(148), Mm(210)
    section.top_margin = section.bottom_margin = Mm(18)
    section.left_margin = section.right_margin = Mm(18)
    doc.add_heading(novel["title"], 0)
    for chapter in novel["chapters"]:
        doc.add_page_break()
        doc.add_heading(chapter["title"], level=1)
        for para in (chapter["content"] or "").split("\n"):
            if para.strip():
                p = doc.add_paragraph(para.strip())
                for run in p.runs:
                    run.font.name = "Noto Sans Myanmar"
                    run.font.size = Pt(11)
    doc.core_properties.author = "G.I AI Novel Studio"
    doc.save(str(path))


def _make_epub(novel, path):
    title = html.escape(novel["title"])
    chapters = novel["chapters"]
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        zf.writestr(
            "META-INF/container.xml",
            '<?xml version="1.0"?><container version="1.0" '
            'xmlns="urn:oasis:names:tc:opendocument:xmlns:container">'
            '<rootfiles><rootfile full-path="OEBPS/content.opf" '
            'media-type="application/oebps-package+xml"/></rootfiles></container>'
        )
        manifest = ['<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>']
        spine = []
        nav = []
        for index, chapter in enumerate(chapters, 1):
            filename = "chapter-" + str(index).zfill(3) + ".xhtml"
            body = "".join(
                "<p>" + html.escape(line) + "</p>"
                for line in (chapter["content"] or "").split("\n") if line.strip()
            )
            xhtml = (
                '<?xml version="1.0" encoding="utf-8"?>'
                '<html xmlns="http://www.w3.org/1999/xhtml"><head>'
                '<title>' + html.escape(chapter["title"]) +
                '</title><meta charset="utf-8"/></head><body><h1>' +
                html.escape(chapter["title"]) + '</h1>' + body + '</body></html>'
            )
            zf.writestr("OEBPS/" + filename, xhtml)
            manifest.append(
                '<item id="ch' + str(index) + '" href="' + filename +
                '" media-type="application/xhtml+xml"/>'
            )
            spine.append('<itemref idref="ch' + str(index) + '"/>')
            nav.append('<li><a href="' + filename + '">' +
                       html.escape(chapter["title"]) + '</a></li>')
        zf.writestr(
            "OEBPS/nav.xhtml",
            '<?xml version="1.0" encoding="utf-8"?><html '
            'xmlns="http://www.w3.org/1999/xhtml" '
            'xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head>'
            '<body><nav epub:type="toc"><h1>မာတိကာ</h1><ol>' +
            "".join(nav) + '</ol></nav></body></html>'
        )
        opf = (
            '<?xml version="1.0" encoding="utf-8"?>'
            '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">'
            '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' +
            str(uuid.uuid4()) + '</dc:identifier><dc:title>' + title +
            '</dc:title><dc:language>my</dc:language><dc:creator>G.I AI Novel Studio</dc:creator></metadata>'
            '<manifest>' + "".join(manifest) + '</manifest><spine>' +
            "".join(spine) + '</spine></package>'
        )
        zf.writestr("OEBPS/content.opf", opf)


@router.get("/api/projects/{novel_id}/export/{format_name}")
def export_project(novel_id: str, format_name: str):
    if format_name not in ("pdf", "docx", "epub"):
        raise HTTPException(404, "pdf, docx, epub တို့ကိုသာ support လုပ်သည်။")
    novel = novel_with_chapters(novel_id)
    if not novel:
        raise HTTPException(404, "Novel မတွေ့ပါ။")
    if not novel["chapters"]:
        raise HTTPException(400, "Export လုပ်ရန် သိမ်းထားသောအခန်း မရှိသေးပါ။")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUTPUT_DIR / (novel_id + "." + format_name)
    try:
        if format_name == "pdf":
            _make_pdf(novel, path)
            media = "application/pdf"
        elif format_name == "docx":
            _make_docx(novel, path)
            media = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        else:
            _make_epub(novel, path)
            media = "application/epub+zip"
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(500, format_name.upper() + " export failed: " + str(exc)[:300]) from None
    return FileResponse(path, media_type=media, filename=_safe_filename(novel["title"], format_name))
