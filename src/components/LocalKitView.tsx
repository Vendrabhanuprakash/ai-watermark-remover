import {useState} from 'react';
import {Check, Copy, Download} from 'lucide-react';
import {
  APP_PY,
  FFMPEG_INSTALL_WIN,
  REQUIREMENTS_TXT,
  RUN_COMMANDS,
  downloadTextFile,
} from '../lib/pythonKit';
import {GITHUB_PAGES_INDEX_HTML} from '../lib/standaloneHtml';

export function LocalKitView() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showPython, setShowPython] = useState(false);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="flex-1 bg-[#0B0E14] px-4 lg:px-8 py-8 max-w-4xl w-full mx-auto flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
          GitHub Pages Deploy Kit
        </h1>
        <p className="mt-2 text-sm text-slate-400 leading-relaxed max-w-2xl">
          This entire app already runs 100% in the browser with no backend, no Python, and zero
          uploads. You can deploy the built Vite <span className="font-mono text-slate-300">dist/</span>{' '}
          folder—or download the single-file standalone{' '}
          <span className="font-mono text-slate-300">index.html</span> below and drop it directly
          into your GitHub repository root.
        </p>
      </div>

      {/* Primary: Single-File Standalone index.html */}
      <section className="rounded-xl border border-[#38BDF8]/40 bg-[#11161F] p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Single-File Standalone index.html
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Zero build step required. Works directly from GitHub Pages on desktop and mobile.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => copy('gh_html', GITHUB_PAGES_INDEX_HTML)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#18202D] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer whitespace-nowrap"
            >
              {copiedKey === 'gh_html' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'gh_html' ? 'Copied' : 'Copy HTML'}
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('index.html', GITHUB_PAGES_INDEX_HTML)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-semibold text-[#082F49] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Download index.html
            </button>
          </div>
        </div>

        <ol className="text-xs text-slate-300 leading-relaxed space-y-1.5 list-decimal list-inside pt-2 border-t border-slate-800/80">
          <li>Download <code className="font-mono text-slate-200">index.html</code> and push it to your repository root.</li>
          <li>Open your repository on GitHub and navigate to <strong>Settings → Pages</strong>.</li>
          <li>Under <strong>Source</strong>, choose <strong>Deploy from a branch</strong>, select <code className="font-mono text-slate-200">main</code> and <code className="font-mono text-slate-200">/ (root)</code>, then click <strong>Save</strong>.</li>
          <li>In about a minute, your app goes live at <code className="font-mono text-[#7DD3FC]">https://&lt;username&gt;.github.io/&lt;repo&gt;/</code>.</li>
        </ol>
      </section>

      <div className="h-px bg-slate-800/80" />

      {/* Optional Offline Python Kit Toggle */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-200">
              Optional: Local Python + OpenCV + FFmpeg Kit
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Use this offline on Windows if you specifically want MP4/H.264 output via OpenCV.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPython((s) => !s)}
            className="rounded-lg border border-slate-700 bg-[#18202D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer whitespace-nowrap"
          >
            {showPython ? 'Hide Python Files' : 'Show Python Files'}
          </button>
        </div>

        {showPython && (
          <div className="flex flex-col gap-6 pt-2">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300">PowerShell Launch Commands</h3>
                <button
                  type="button"
                  onClick={() => copy('run', RUN_COMMANDS)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                >
                  {copiedKey === 'run' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'run' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="rounded-lg border border-slate-800 bg-[#11161F] p-4 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
                {RUN_COMMANDS}
              </pre>
              <p className="text-xs text-slate-500">
                Optional FFmpeg install: <code className="font-mono text-slate-300">{FFMPEG_INSTALL_WIN}</code>
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-slate-300">requirements.txt</h3>
                <button
                  type="button"
                  onClick={() => downloadTextFile('requirements.txt', REQUIREMENTS_TXT)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
              <pre className="rounded-lg border border-slate-800 bg-[#11161F] p-4 font-mono text-xs text-slate-300 overflow-x-auto leading-relaxed">
                {REQUIREMENTS_TXT}
              </pre>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold text-slate-300">app.py (Photos + Videos + Blur)</h3>
                <button
                  type="button"
                  onClick={() => downloadTextFile('app.py', APP_PY)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              </div>
              <pre className="max-h-[380px] rounded-lg border border-slate-800 bg-[#11161F] p-4 font-mono text-xs text-slate-300 overflow-auto leading-relaxed">
                {APP_PY}
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
