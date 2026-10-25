"""
Script tái cấu trúc codebase cho dự án (Next.js + FastAPI + Roo Code)
Tự động tạo các thư mục/file còn thiếu và có phần riêng để dọn dẹp các thư mục CLI cũ.
"""

import os
import shutil
from pathlib import Path

# Thư mục gốc dự án (mặc định lấy thư mục đặt file script)
ROOT_DIR = Path(__file__).resolve().parent

# ==========================================
# PHẦN 1: TẠO THƯ MỤC & FILE CÒN THIẾU
# (Cái gì có rồi sẽ tự động bỏ qua)
# ==========================================

DIRECTORIES_TO_CREATE = [
    # Backend
    ROOT_DIR / "backend" / "data",
    ROOT_DIR / "backend" / "models",
    # Frontend
    ROOT_DIR / "frontend" / "components",
    ROOT_DIR / "frontend" / "lib",
    # Thư mục skills tinh gọn phục vụ Roo Code đọc tài liệu
    ROOT_DIR / "skills" / "impeccable" / "reference",
    ROOT_DIR / "skills" / "taste",
    ROOT_DIR / "skills" / "emil-design",
]

CLINERULES_TEMPLATE = """# PROJECT CORE RULES & TECH STACK
- Frontend: Next.js (App Router, TypeScript, Tailwind CSS, Framer Motion, Three.js / @react-three/fiber).
- Backend: FastAPI (Python 3.11+, scikit-learn, joblib, Google BigQuery).
- Sơ đồ kiến trúc: Tuân thủ quy định tại tài liệu nghiên cứu (FastAPI load artifact model, whitelist router an toàn, không chạy arbitrary SQL).

# DESIGN & CODE QUALITY STANDARDS (3 SKILLS)
Khi dựng UI, layout hoặc viết component, bạn BẮT BUỘC phải tuân thủ các nguyên tắc sau:

1. Thẩm mỹ & Typography (Taste):
- Tối giản, thanh lịch, typography có phân cấp thị giác rõ ràng (display, headline, body).
- Tránh phong cách generic AI (không lạm dụng viền màu mè, không dùng gradient text bừa bãi, không dùng drop-shadow cứng).

2. Tiêu chuẩn giao diện (Impeccable):
- Kiểm tra danh sách cấm tại: skills/impeccable/reference/craft-floor.md
- Khi tổ chức layout hoặc refactor component, hãy chủ động đọc file: skills/impeccable/reference/layout.md
- Luôn xử lý đầy đủ các trạng thái: loading skeleton, empty state, error handling, responsive mobile/desktop.

3. Chuyển động & Micro-interactions (Emil's skill):
- Khi viết animation, hãy tham khảo file: skills/impeccable/reference/animate.md
- Sử dụng spring physics mượt mà qua Framer Motion (ease-out tự nhiên, exit nhanh hơn entrance).
- Tránh animation giật cục, không thêm hiệu ứng chuyển động thừa thãi làm chậm thao tác người dùng.

# TOOLING USAGE INSTRUCTION
Trước khi bắt tay code một component UI phức tạp (như Dashboard hay Quả địa cầu 3D), hãy đọc lướt qua các file tham chiếu trong skills/impeccable/reference/ để đảm bảo code sinh ra đúng tiêu chuẩn chất lượng cao nhất.
"""

PLACEHOLDER_FILES = {
    ROOT_DIR / ".clinerules": CLINERULES_TEMPLATE,
    ROOT_DIR / "frontend" / "lib" / "api.ts": (
        "// Cấu hình Base URL kết nối sang FastAPI\n"
        "export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';\n"
    ),
    ROOT_DIR / "frontend" / "components" / "Globe3D.tsx": (
        "'use client';\n\n"
        "import React from 'react';\n\n"
        "export default function Globe3D() {\n"
        "  return (\n"
        "    <div className=\"w-full h-[500px] flex items-center justify-center bg-slate-900 text-white rounded-xl\">\n"
        "      <p>Globe3D Component (Ready for @react-three/fiber)</p>\n"
        "    </div>\n"
        "  );\n"
        "}\n"
    ),
    ROOT_DIR / "frontend" / "components" / "Dashboard.tsx": (
        "'use client';\n\n"
        "import React from 'react';\n\n"
        "export default function Dashboard() {\n"
        "  return (\n"
        "    <div className=\"p-6\">\n"
        "      <h2 className=\"text-2xl font-bold mb-4\">EDA Dashboard</h2>\n"
        "    </div>\n"
        "  );\n"
        "}\n"
    ),
    ROOT_DIR / "frontend" / "components" / "ModelCompare.tsx": (
        "'use client';\n\n"
        "import React from 'react';\n\n"
        "export default function ModelCompare() {\n"
        "  return (\n"
        "    <div className=\"p-6\">\n"
        "      <h2 className=\"text-2xl font-bold mb-4\">Model Comparison</h2>\n"
        "    </div>\n"
        "  );\n"
        "}\n"
    ),
    ROOT_DIR / "frontend" / "components" / "ChatAgent.tsx": (
        "'use client';\n\n"
        "import React from 'react';\n\n"
        "export default function ChatAgent() {\n"
        "  return (\n"
        "    <div className=\"p-6\">\n"
        "      <h2 className=\"text-2xl font-bold mb-4\">AI Agent Assistant</h2>\n"
        "    </div>\n"
        "  );\n"
        "}\n"
    ),
}


def setup_structure():
    print("=== BẮT ĐẦU TẠO CẤU TRÚC CODEBASE ===")

    # 1. Tạo các thư mục mới
    for directory in DIRECTORIES_TO_CREATE:
        if not directory.exists():
            directory.mkdir(parents=True, exist_ok=True)
            print(f"[+] Đã tạo thư mục: {directory.relative_to(ROOT_DIR)}")
        else:
            print(f"[.] Đã tồn tại (bỏ qua): {directory.relative_to(ROOT_DIR)}")

    # 2. Chép toàn bộ tài liệu hướng dẫn từ .claude sang skills/ để Roo Code đọc
    source_ref = ROOT_DIR / ".claude" / "skills" / "impeccable" / "reference"
    target_ref = ROOT_DIR / "skills" / "impeccable" / "reference"
    if source_ref.exists():
        for file in source_ref.glob("*.md"):
            dest_file = target_ref / file.name
            if not dest_file.exists():
                shutil.copy2(file, dest_file)
                print(f"[+] Sao chép tài liệu skill: {file.name}")
            else:
                print(f"[.] Đã tồn tại (bỏ qua): {dest_file.relative_to(ROOT_DIR)}")

    # 3. Tạo các file template nếu chưa có
    for file_path, content in PLACEHOLDER_FILES.items():
        if not file_path.exists():
            file_path.parent.mkdir(parents=True, exist_ok=True)
            with open(file_path, "w", encoding="utf-8") as f:
                f.write(content)
            print(f"[+] Đã tạo file: {file_path.relative_to(ROOT_DIR)}")
        else:
            print(f"[.] Đã tồn tại (bỏ qua): {file_path.relative_to(ROOT_DIR)}")

    print("\n=== HOÀN TẤT THIẾT LẬP CẤU TRÚC! ===\n")


# ==========================================
# PHẦN 2: DỌN DẸP / XÓA THƯ MỤC THỪA (TÁCH RIÊNG)
# ==========================================

PATHS_TO_CLEAN = [
    ROOT_DIR / ".claude",
    ROOT_DIR / ".codex",
    ROOT_DIR / ".impeccable",
    ROOT_DIR / ".agents",
    ROOT_DIR / "data" / "skills",
    ROOT_DIR / "skills-lock.json",
]


def cleanup_obsolete_artifacts(confirm: bool = False):
    print("=== DỌN DẸP CÁC THƯ MỤC / ARTIFACT CLI CŨ ===")
    if not confirm:
        print("[AN TOÀN] Cờ `confirm=False` đang bật. Không có file nào bị xóa.")
        print("Danh sách các mục sẽ dọn dẹp khi bật confirm:")
        for path in PATHS_TO_CLEAN:
            if path.exists():
                print(f"  - Mục tiêu xóa: {path.relative_to(ROOT_DIR)}")
            else:
                print(f"  - Đã sạch (không tồn tại): {path.name}")
        print("\n-> Để thực hiện xóa thật, chỉnh dòng cuối: cleanup_obsolete_artifacts(confirm=True)\n")
        return

    for path in PATHS_TO_CLEAN:
        if path.exists():
            try:
                if path.is_dir():
                    shutil.rmtree(path)
                    print(f"[-] Đã xóa thư mục: {path.relative_to(ROOT_DIR)}")
                else:
                    path.unlink()
                    print(f"[-] Đã xóa file: {path.relative_to(ROOT_DIR)}")
            except Exception as e:
                print(f"[!] Lỗi khi xóa {path.name}: {e}")
        else:
            print(f"[.] Đã sạch từ trước: {path.name}")

    print("=== HOÀN TẤT DỌN DẸP! ===")


if __name__ == "__main__":
    # Bước 1: Tạo cấu trúc mới & sao chép tài liệu skill sang skills/
    setup_structure()

    # Bước 2: Dọn dẹp thư mục cũ
    # - Mặc định là False để bạn xem thử danh sách file/folder trước.
    # - Khi đã sẵn sàng xóa vĩnh viễn, đổi thành: confirm=True
    cleanup_obsolete_artifacts(confirm=True)