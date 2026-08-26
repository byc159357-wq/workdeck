/* 应用品牌 Logo —— 来源于用户提供的 Workspace Logo（iMac 风格工作站图标）。 */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="wd-bg-pm" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f2f2f7" />
        </linearGradient>
        <linearGradient id="wd-screen-pm" x1="22" y1="24" x2="78" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e0f0ff" />
        </linearGradient>
        <linearGradient id="wd-glass-pm" x1="19" y1="23" x2="81" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,255,255,0.9)" />
          <stop offset="40%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" rx="24" fill="url(#wd-bg-pm)" />
      <rect x="0.5" y="0.5" width="99" height="99" rx="23.5" fill="none" stroke="#ffffff" strokeWidth="1" />
      <rect x="0.5" y="0.5" width="99" height="99" rx="23.5" fill="none" stroke="rgba(0,0,0,0.03)" strokeWidth="1" />
      <rect x="46" y="64" width="8" height="12" fill="#98989d" />
      <rect x="40" y="73" width="20" height="3" rx="1.5" fill="#86868b" />
      <rect x="15" y="19" width="70" height="46" rx="6" fill="#151516" />
      <rect x="15.5" y="19.5" width="69" height="45" rx="5.5" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1" />
      <rect x="18" y="22" width="64" height="40" rx="3.5" fill="url(#wd-screen-pm)" />
      <rect x="18" y="22" width="64" height="40" rx="3.5" fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth="1" />
      <path d="M18 22 L 55 22 L 18 55 Z" fill="url(#wd-glass-pm)" opacity="0.5" />
      <rect x="19" y="80" width="62" height="2" fill="rgba(0,0,0,0.08)" style={{ filter: 'blur(1px)' }} />
      <rect x="20" y="77" width="38" height="4" rx="2" fill="#1d1d1f" />
      <rect x="20" y="77" width="38" height="2" rx="1" fill="#3a3a3c" />
      <rect x="62" y="77" width="18" height="4" rx="2" fill="#1d1d1f" />
      <rect x="62" y="77" width="18" height="2" rx="1" fill="#3a3a3c" />
    </svg>
  )
}