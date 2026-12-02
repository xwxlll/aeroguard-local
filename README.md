# 巡安 · 无人机巡检安全工作台

可在本机运行的中文安全管理工作台。使用同一套界面管理系统资产、整改问题、复测证据、报告和学习任务，按系统、级别、月份及状态筛选并导出工作简报。

## Windows 11 快速开始

安装 **Node.js 24 或更高版本**。在终端输入 `node -v` 检查版本。通过 Git 拉取更新还需要 Git for Windows。

1. 从自己的 GitHub 仓库克隆项目，或下载并解压完整项目包。
2. 双击项目目录中的 **start.cmd**。脚本启动服务后自动打开 **http://localhost:3000**，请保留终端窗口。直接运行无需安装 npm 依赖。
3. 在终端按 Ctrl+C 停止服务。此后再次双击 start.cmd 即可继续工作。

**一键拉取并启动**　已安装 Git 和 Node.js 后，可单独保存仓库里的 `get-and-start.cmd` 并双击运行。脚本在同目录下克隆项目，后续运行将从同一远程仓库拉取更新。私有仓库首次克隆可能需要通过 Git Credential Manager 登录。

也可在 PowerShell 中执行一条命令：

```powershell
git clone https://github.com/xwxlll/aeroguard-local.git; if ($LASTEXITCODE -eq 0) { .\aeroguard-local\start.cmd }
```

**更新**　先停止正在运行的服务，再双击 **update-and-start.cmd**。脚本从当前分支的上游执行 `git pull --ff-only`，拉取成功后启动。ZIP 解压目录可直接启动，使用 Git 更新需要克隆得到的工作目录。

**端口占用**　可在项目目录的 PowerShell 中指定其他端口。

```powershell
$env:PORT = '8080'
.\start.cmd
```

## macOS 和 Linux

在项目目录运行 `node server.mjs` 并访问 http://localhost:3000。运行 `sh start.sh` 会尝试打开系统默认浏览器。可通过 `PORT=8080 node server.mjs` 更换端口。

## 数据与备份

- 服务仅监听 127.0.0.1。每台电脑维护各自的本地数据，初始资产和问题台账为空；内置 5 类待开展检查项和 3 项工作计划。
- 资产、问题、复测历史和附件都存入项目的 `data/aeroguard.sqlite`。单个附件上限 20 MB。使用 `AEROGUARD_DATA_DIR` 可指定独立数据目录。
- 备份时先停止服务，再复制完整 `data` 目录。恢复时先保留当前目录的备份，再放回需恢复的目录并启动。
- Git 仅分发应用代码；本地数据目录已被忽略。云端 Sites 与本机使用独立存储。导出的 Markdown 简报适合汇报，恢复完整数据应使用目录备份。

## 开发与验证

前端入口为 `main.tsx`，主要界面在 `page.tsx`、`editor.tsx`，使用 React、TypeScript 和 esbuild。项目包含已经构建的 `app.js` 与 `app.css`。后端使用 Node.js 内置 HTTP 和 SQLite 模块。日常启动无需 Docker、云账号或 API Key。

```sh
npm ci
npm run build
npm test
npm start
```

测试使用独立临时数据库，覆盖问题复测、版本冲突、附件上传下载与重启持久化。前端修改后运行构建，并把更新后的 app.js 和 app.css 文件与对应源码一并提交。若看到 node:sqlite 的实验性提示，可根据终端打印的地址打开工作台。


## 常态化自查与本地工作包

在“常态化自查”页面选择部门提供的 JSON 工作包。先查看分类数量，再确认导入。工作包内的记录和原始附件在一个 SQLite 事务内写入，已有编号会跳过，已有工作记录和编辑内容会保留。该文件含部门内部材料，请存放在仓库目录之外。

每轮新建一个批次，填写系统、周期、责任人、实际核查日期、授权范围、版本和测试限制。选择关联问题后逐条记录本轮结论；“本轮确认”需要说明与证据编号。问题修复的复测历史通过“复测记录”维护。保存批次后，在批次清单点“导出 Word 报告”。将人工复核后的定稿在“报告资料”归档，回填到相应批次。报告由已保存记录生成，持续修订时请将各次签发版本分开归档。
