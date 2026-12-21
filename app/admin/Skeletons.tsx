// Placeholders shown while admin data loads. They sit in the real cards and grids, so little moves when the data lands.

type Size = number | string;
const Bone = ({ w = '100%', h = 14, r }: { w?: Size; h?: Size; r?: Size }) => <span className="bone" style={{ width: w, height: h, borderRadius: r }} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Says "Loading" once to screen readers and hides the shapes from them. */
function Loading({ what, className, children }: { what: string; className: string; children: React.ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">Loading {what}…</span>
      <div className={className} aria-hidden>{children}</div>
    </div>
  );
}

const CardHead = () => <div className="adm-card-head"><div className="bones"><Bone w={150} h={20} /><Bone w={230} h={13} /></div></div>;

const BARS = [38, 62, 45, 80, 56, 70, 92, 50, 66, 84, 48, 74, 58, 88];
const ChartBones = () => (
  <div className="adm-card">
    <CardHead />
    <div className="bone-chart">{BARS.map((h, i) => <Bone key={i} h={`${h}%`} r="4px 4px 0 0" />)}</div>
  </div>
);

const RankBones = () => (
  <div className="adm-card">
    <CardHead />
    <div className="bones wide">{[90, 72, 55, 40, 26].map(w => <div key={w} className="bone-rank"><Bone w="80%" /><Bone w={`${w}%`} /></div>)}</div>
  </div>
);

const TableBones = ({ rows, cols }: { rows: number; cols: number }) => (
  <div className="bone-table">
    {times(rows).map(r => (
      <div key={r} style={{ gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)` }}>
        {times(cols).map(c => <Bone key={c} w={`${[82, 64, 74, 56][(r + c) % 4]}%`} />)}
      </div>
    ))}
  </div>
);

const KpiBones = ({ n }: { n: number }) => (
  <div className="adm-kpis">
    {times(n).map(i => <div key={i} className="adm-kpi bones"><Bone w="70%" h={13} /><Bone w="50%" h={34} /><Bone w="85%" h={13} /><Bone w="65%" h={12} /></div>)}
  </div>
);

export function UsageSkeleton({ game }: { game: string }) {
  const party = game !== 'all' && game !== 'quiz';
  return (
    <Loading what="the numbers" className="adm-body">
      <KpiBones n={party ? 5 : 7} />
      {game === 'all' && <div className="adm-card"><CardHead /><TableBones rows={5} cols={4} /></div>}
      <ChartBones />
      <div className="adm-grid"><ChartBones /><ChartBones />{!party && <ChartBones />}<RankBones /></div>
    </Loading>
  );
}

export const GamesSkeleton = ({ what = 'the games' }: { what?: string }) => (
  <Loading what={what} className="adm-card"><CardHead /><TableBones rows={8} cols={4} /></Loading>
);

export const GameRecordSkeleton = () => (
  <Loading what="the game" className="adm-body">
    <div className="adm-card bones"><Bone w={120} h={24} r={999} /><Bone w="45%" h={32} /><Bone w="70%" h={15} /></div>
    <KpiBones n={4} />
    <div className="adm-card"><CardHead /><TableBones rows={4} cols={4} /></div>
    <div className="adm-card">
      <CardHead />
      <div className="bones wide">{times(4).map(i => <div key={i} className="bones"><Bone w={`${[60, 48, 70, 54][i]}%`} h={16} /><Bone w="38%" h={22} r={999} /></div>)}</div>
    </div>
  </Loading>
);

export const FeedbackSkeleton = () => (
  <Loading what="feedback" className="adm-fb">
    <div className="adm-fb-filters"><Bone w="min(390px, 100%)" h={44} r={999} /><Bone w={230} h={44} r={999} /></div>
    <div className="adm-fb-list">
      {times(3).map(i => (
        <div key={i} className="adm-card bones wide">
          <Bone w={220} h={22} r={999} />
          <div className="bones"><Bone w="92%" h={16} /><Bone w={`${[60, 35, 48][i]}%`} h={16} /></div>
          <div className="bone-ends"><Bone w={130} /><Bone w={110} h={34} r={10} /></div>
        </div>
      ))}
    </div>
  </Loading>
);

export const DrawingsSkeleton = () => (
  <Loading what="drawings" className="adm-fb">
    <div className="adm-fb-filters"><Bone w={210} h={44} r={999} /></div>
    <div className="adm-drawings">
      {times(6).map(i => <div key={i} className="adm-card bones"><Bone h={160} r={14} /><Bone w="50%" h={20} /><Bone w="80%" h={13} /></div>)}
    </div>
  </Loading>
);
