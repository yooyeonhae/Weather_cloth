import { NavLink } from 'react-router-dom'

/** 하단 고정 내비게이션. 항목은 3개까지만 둔다 — 아이가 헤맬 여지를 줄이기 위해. */
export function AppNav() {
  const linkClass = ({ isActive }: { isActive: boolean }) => `app-nav__item ${isActive ? 'app-nav__item--on' : ''}`

  return (
    <nav className="app-nav" aria-label="주요 메뉴">
      <NavLink className={linkClass} to="/" end>
        <span className="app-nav__icon" aria-hidden="true">
          ☀️
        </span>
        오늘
      </NavLink>
      <NavLink className={linkClass} to="/closet">
        <span className="app-nav__icon" aria-hidden="true">
          🧺
        </span>
        옷장
      </NavLink>
      <NavLink className={linkClass} to="/settings">
        <span className="app-nav__icon" aria-hidden="true">
          ⚙️
        </span>
        설정
      </NavLink>
    </nav>
  )
}
