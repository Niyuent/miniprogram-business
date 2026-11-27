# -*- coding: utf-8 -*-
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from pathlib import Path


def set_run_font(run, size=11, bold=False, color=None):
    run.bold = bold
    run.font.size = Pt(size)
    run.font.name = "Microsoft YaHei"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    if color is not None:
        run.font.color.rgb = color


def add_heading_cn(doc, text, level=1):
    h = doc.add_heading(text, level=level)
    for run in h.runs:
        set_run_font(run, size=14 if level == 1 else 12, bold=True)
    return h


def add_p(doc, text, bold=False, size=11):
    para = doc.add_paragraph()
    run = para.add_run(text)
    set_run_font(run, size=size, bold=bold)
    return para


def add_bullets(doc, items, style="List Bullet"):
    for text in items:
        para = doc.add_paragraph(text, style=style)
        for run in para.runs:
            set_run_font(run)


def main():
    out = Path(r"D:\shangmeng\docs") / "小程序GitHub改动说明-miniprogram-business.docx"
    out.parent.mkdir(parents=True, exist_ok=True)

    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Microsoft YaHei"
    style.font.size = Pt(11)
    style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = title.add_run("小Z随身版 · GitHub 改动说明")
    set_run_font(r, size=18, bold=True)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sr = sub.add_run("仓库：https://github.com/Niyuent/miniprogram-business")
    set_run_font(sr, size=10, color=RGBColor(0x55, 0x65, 0x6E))

    add_heading_cn(doc, "1. 提交信息", 1)
    add_p(doc, "仓库地址：https://github.com/Niyuent/miniprogram-business.git")
    add_p(doc, "分支：master")
    add_p(doc, "本次提交：3ba9d60")
    add_p(doc, "上一版本：f1c3e1d")
    add_p(
        doc,
        "提交说明：同步小程序：登录域名提示与探活、AI 海报风格选择、去掉拍菜单/美化并保留拍照记账。",
    )
    add_p(doc, "统计：11 个文件变更，+636 / -171 行")
    add_p(doc, "作者：Frinklin-cyber")
    add_p(doc, "时间：2026-10-22 20:30:58 +0800")

    add_heading_cn(doc, "2. 改动总览", 1)
    add_p(doc, "相对 GitHub 上一版（f1c3e1d），本次主要围绕真机联调体验与 AI 能力收敛：")
    add_bullets(
        doc,
        [
            "登录页：接口探活更清晰；识别「url not in domain list」并给出勾选「不校验合法域名」指引；网络设置默认收起，避免误以为切 IP 才能登录。",
            "AI 海报：对齐小Z Web，点击后弹出全部风格列表（约 20 种），可选画幅/光影/色调，再「直接生成」或「选参考图生成」。",
            "快捷能力精简：去除「拍菜单录入」「图片美化」入口；保留「拍照记账」「问经营」「AI 海报」。",
            "Zero 联调：增强鉴权/报错文案；拍照记账错误解析支持 detail 字段；餐饮业态纠正辅助逻辑。",
            "工程配置：project.config.json 显式 urlCheck=false；局域网默认 IP 更新为 10.5.19.30。",
        ],
    )

    add_heading_cn(doc, "3. 文件级变更清单", 1)
    rows = [
        ("project.config.json", "修改", "setting 增加 urlCheck: false，避免微信校验本地 HTTP 域名"),
        ("src/pages/login/index.vue", "修改", "登录探活摘要条；域名拦截专用提示；网络设置折叠；文案改为「点下方账号进入」"),
        ("src/utils/errors.ts", "修改", "新增 isDomainListError；域名拦截友好提示"),
        ("src/utils/request.ts", "修改", "DEV_LAN_HOST 更新为 10.5.19.30（真机默认局域网 IP）"),
        ("src/utils/subscribe.ts", "修改", "与联调相关的小幅同步"),
        ("src/components/panels/AiPanel.vue", "修改", "海报风格底部弹层；去掉拍菜单/美化；快捷区改为拍照记账/问经营/AI海报"),
        ("src/components/SlideSheet.vue", "修改", "弹层支持更高内容区（max-height），适配风格列表滚动"),
        ("src/services/xiao-z.ts", "修改", "模板完整字段；海报传 lighting/tone/size；错误解析增强；业态纠正辅助"),
        ("src/config.ts", "修改", "注释改为「拍照记账 / AI 海报需要 Zero JWT」"),
        ("src/components/panels/MallPanel.vue", "修改", "兑换 requestId 长度截断（≤32）"),
        ("src/components/panels/VerifyPanel.vue", "修改", "兑券 requestId 长度截断（≤32）"),
    ]
    table = doc.add_table(rows=1, cols=3)
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    hdr[0].text = "文件"
    hdr[1].text = "类型"
    hdr[2].text = "说明"
    for path, kind, desc in rows:
        cells = table.add_row().cells
        cells[0].text = path
        cells[1].text = kind
        cells[2].text = desc

    add_heading_cn(doc, "4. 功能说明（相对上一版）", 1)

    add_heading_cn(doc, "4.1 登录与真机联调", 2)
    add_bullets(
        doc,
        [
            "探活成功时显示「接口正常 · 主机」；失败时展开网络设置。",
            "若报错含 url not in domain list：明确提示在开发者工具「详情 → 本地设置」勾选不校验合法域名后编译。",
            "局域网按钮使用当前 DEV_LAN_HOST（10.5.19.30），避免继续点过期 IP。",
        ],
    )

    add_heading_cn(doc, "4.2 AI 海报风格选择", 2)
    add_bullets(
        doc,
        [
            "拉取 Zero /api/creative/templates，展示全部风格卡片（缩略图、名称、分类、描述）。",
            "支持画幅 1:1 / 9:16 / 16:9，以及模板自带的光影、色调选项。",
            "生成时携带 template_id、lighting、tone、size，可选参考图。",
        ],
    )

    add_heading_cn(doc, "4.3 快捷能力收敛", 2)
    add_bullets(
        doc,
        [
            "已移除前端入口：拍菜单录入、图片美化。",
            "保留：拍照记账（Zero 小票识别）、问经营、AI 海报。",
            "拍照记账接口实测可用；需清晰小票图，模糊图会返回「没看清」类提示。",
        ],
    )

    add_heading_cn(doc, "5. 本地验证建议", 1)
    add_bullets(
        doc,
        [
            "微信开发者工具导入 web-mini 或 dist/dev/mp-weixin，勾选「不校验合法域名」。",
            "确保商盟网关 :80 与 Zero :8001 已启动。",
            "商家测试账号登录（如王主体）→ AI 页：试拍照记账、AI 海报风格列表。",
        ],
        style="List Number",
    )

    add_heading_cn(doc, "6. 对比摘要", 1)
    add_p(doc, "上一版（f1c3e1d）：已含登录探活雏形、核销发积分识券、发券营销与 AI 面板基础能力。")
    add_p(
        doc,
        "本版（3ba9d60）：补齐域名拦截提示与海报风格选择体验，去掉菜单/美化入口，并修正真机默认局域网 IP 与 requestId 长度问题。",
    )

    footer = doc.add_paragraph()
    fr = footer.add_run("\n文档生成时间：2026-10-22 · 对应提交 3ba9d60")
    set_run_font(fr, size=9, color=RGBColor(0x88, 0x88, 0x88))

    doc.save(str(out))
    print(str(out))
    print("bytes", out.stat().st_size)


if __name__ == "__main__":
    main()
