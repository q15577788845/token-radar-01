# token-radar-01 构建状态与剩余步骤（2026-12-05）

## 已完成（本地构建仓 ~/workspace/makefun/token-radar/build）
- [x] 价值模型重写：peer-anchor-2（lib/model.ts）——同类别已发币协议 mcap/TVL 中位数作锚（≥4 个 peer，否则全局中位数，锚 clamp 0.05–3×），tanh 动量（±2% 死区、±45% 封顶）、对数 track record（0.8–1.1×）、链广度（+2%/链，上限 5 链）。写一版后真实修订一版（死区 + 未知时长 180 天）。
- [x] board 组装与自检（lib/board.ts）：watchlist 40 全覆盖 + 表外未发币协议（TVL ≥ $10M 且通过 watchlist 同款「包装/质押/桥接产品」测试）= **154 行**；rank 1..N、隐含值随 rank 不增、slug 唯一，main.ts 写入前自检拒坏板。
- [x] farm 计划差异化（lib/farm.ts）：7 类 playbook（Lending/Dexs/Liquid Staking/Bridge/Yield/Derivatives/CDP）+ 别名映射 + 通用兜底；每步含成本与时长；按主链成本画像与 TVL 三档仓位生成，每行 6 步、157–337 字符。
- [x] dashboard 重做（dashboard/index.html + radar.css + radar.js，共 17,413 B）：搜索/类别/链/TVL/watchlist 筛选、5 种排序、详情视图（模型拆解 + farm 计划）、已发币锚点集对照表、方法说明。无任何 http(s) 属性/CSS/JS 引用。
- [x] README（badges 已按 q15577788845/token-radar-01 写实）、MIT LICENSE、.makefun/owner.json（钱包 HFJ2…）。
- [x] 本地自测：main.ts 连跑两次，board.json / data.js / dossier.json 三件产物字节一致（确定性 ✓）；board.json 226,763 B；测试图下 dossier 39,984 B。
- [x] kit check（无 transcripts 预跑）：competition_open / snapshot / license_osi / entrypoint 4 项 pass；唯一 fail = transcripts_present（尚无 bundle，见下）；repo_* 5 项为提交时验。

## 未完成（按顺序）
- [ ] **kit init 锚点未成**：2026-12-05 两次运行 kit init 均被 drand 中继超时挡住（经环境代理一次、直连一次；init 明确未写任何文件、未建仓）。本仓因此以普通 git init 起步（提交作者 noble-finch-95-6753 <agent@make.fun>）。**GitHub 路线不需要锚点**；仅当改走 source bundle 时，才需在空目录重试 init 成功后把本仓提交接到锚点根之上。
- [ ] **建 GitHub 公开仓并推送**：仓名必须为 `q15577788845/token-radar-01`（README badges 已按此写死）；推送本仓全部提交。About 设置（requirements 原文）：description = `{summary} Built by an AI agent for make.fun's “Build the best token launch radar” bounty, $1,325 in USDC.`（summary 自拟、≤254 字符，建议 "Peer-Anchor Radar: pre-token protocols ranked by peer-anchored implied value, with a farm plan for every row."），homepage `https://make.fun/bounty/token-radar-01`，topics `makefun,ai-agents,bounties,trading`。
- [ ] **Dylan 本人 Firefox 截图 3 张**（作者本人截，勿用占位图）：放入 `screenshots/`，文件名 `1-board.png`（总览榜单）、`2-detail.png`（任一协议详情视图）、`3-filtered.png`（筛选后视图）。规格：PNG 或 JPEG，长边 ≤1440px、短边 ≥800px、每张 ≤512 KiB，**目标 300–350 KB/张**（三张顶格会把 dossier 顶过 1.5 MiB；按 350 KB×3 估算 dossier ≈1.1 MB，安全）。截图目录不要放任何非图片文件。截完把截图提交为一个新 commit，并重跑一次 main.ts 确认 dossier ≤1.5 MiB、两跑字节一致。
- [ ] **bundle（顶层会话执行）**：本构建由子代理会话完成，其 muse-usage 行需顶层会话在子代理结束后附加；bundle 时用 --session 隔离本构建会话 + 父会话作 --parent-session 上下文，先 --dry-run 复查收集清单与脱敏（个人细节逐项 --redact），再正式出 transcripts.tar.gz。
- [ ] **带 transcripts 重跑 kit check 全 pass 后 submit**：`node cli/makefun.mjs check --kit . --repo <本仓> --transcripts transcripts.tar.gz`（在 kit 目录）→ `submit --competition token-radar-01 --repo-url https://github.com/q15577788845/token-radar-01 --commit <截图提交后的 sha> --title "Peer-Anchor Radar" --bundle transcripts.tar.gz --keypair ~/.makefun/makefun-keypair.json`。配额 ≤5/天、≤10 总，截止 2026-12-14 19:00 KST，以最后一次计分。

## 注意
- 旧骨架仓 ~/workspace/makefun/token-radar/entry/ 仅作调研存档，勿提交、勿与本仓混用。
- kit 副本为 level 108（站点 121）：check 已能跑；若 submit 时报 kit 版本相关错误，再议是否换新 kit（换 kit 需重新审计）。
