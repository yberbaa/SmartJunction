import { LiveAnalysis } from "./live-analysis";

export default function Page() {
  return <>
    <header className="topbar">
      <div className="topbar-inner">
        <div className="brand"><span className="signal" aria-hidden="true"><i /><i /><i /></span>SmartJunction</div>
      </div>
    </header>
    <main>
      <div className="page-heading">
        <div><h1>Kavşak yoğunluk paneli</h1><p>MOBESE kamera kaydı · İnce ayarlı YOLO</p></div>
        <span className="recording"><i aria-hidden="true" />Video analizi · 3 kare/sn</span>
      </div>
      <LiveAnalysis />
    </main>
  </>;
}
