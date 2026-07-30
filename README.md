# 오늘 뭐 입지

아이 옷 사진 + 오늘 날씨로 아침 옷차림을 추천하는 앱. 배경/요구사항은 `PRD_아이옷차림추천앱.md`, 개발 규칙은 `CLAUDE.md` 참고.

## 확정된 전제

- **Supabase 기반** — Auth(보호자 로그인) + Database(옷/설정) + Storage(옷 사진) + Edge Function(날씨 프록시).
- 대상 아이 연령: 초등 저학년(7~9세)
- 추천 노출: 앱 진입 시 홈 화면 (푸시/위젯은 이번 범위 아님)
- 날씨: OpenWeatherMap API(Current Weather Data, 무료 티어). API 키 노출을 막기 위해 Supabase Edge Function을 프록시로 둔다.

## 실행

```bash
npm install
cp .env.example .env   # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY 채우기
npm run dev            # http://localhost:5173
npm run typecheck
npm run build
```

Supabase 프로젝트가 필요하다(로컬 `supabase start` 또는 클라우드 프로젝트). 스키마는 `supabase/migrations`를
`supabase db push`로 적용한다. Edge Function 배포/시크릿 설정은 아래 참고.

## 구조

```
src/
├─ data/
│  ├─ supabaseClient.ts # Supabase client 싱글턴
│  └─ repository.ts     # 데이터 접근 창구. 화면은 여기만 알고 Supabase 호출은 이 파일 안에서만 한다
├─ features/
│  ├─ auth/             # 보호자 로그인/가입 (Supabase Auth)
│  ├─ closet/           # 옷 등록·태깅·목록, 업로드 전 이미지 리사이즈
│  ├─ settings/         # 아이 이름 + 날씨 조회 기준 지역, 로그아웃
│  └─ recommendation/   # 홈(오늘의 추천) — 날씨 연동 + 규칙 기반 추천 로직
├─ components/          # AppNav, Button, ChipGroup
├─ styles/              # tokens.css(아동 UI 수치) + components.css
└─ types/clothing.ts    # 도메인 타입

supabase/
├─ migrations/          # 정본 스키마: profiles/children/clothes/weather_cache, RLS, Storage 정책
└─ functions/
   └─ weather-proxy/    # 공공데이터포털(기상청 단기예보) 프록시 Edge Function
```

## 데이터 보관에 대해

- 아이 사진과 위치는 **Supabase에 저장된다.** 사진은 비공개 Storage 버킷(`clothes-photos`)에 두고
  RLS/Storage 정책으로 본인 계정 외 접근을 막는다 — `supabase/migrations/*_rls_policies.sql`,
  `*_storage_policies.sql` 참고.
- 위치는 소수점 5자리까지만 저장하고, 날씨 캐시(`weather_cache`)에는 그보다 성긴 격자(소수점 2자리)만 남긴다.
- OpenWeatherMap API 키는 프론트엔드로 절대 전달되지 않는다 — `weather-proxy` Edge Function의
  환경변수(Supabase secrets)에만 존재한다.

## `supabase/functions/weather-proxy` 배포

```bash
supabase functions deploy weather-proxy
supabase secrets set OPENWEATHERMAP_API_KEY="<https://home.openweathermap.org/api_keys 에서 발급받은 키>"
```

로컬에서 함수만 테스트하려면 `supabase functions serve weather-proxy`를 쓰고,
`supabase/functions/.env.local`(커밋하지 않음)에 `OPENWEATHERMAP_API_KEY`를 넣는다.

⚠️ 무료 티어(Current Weather Data)는 강수확률(pop)을 제공하지 않는다. 응답의 `rain`/`snow`
필드 유무(지금 내리고 있는지)로 근사하므로, 예보 확률만큼 정확하지 않다는 점을 감안한다.
새로 발급한 키는 활성화까지 최대 2시간 정도 걸릴 수 있다(OpenWeatherMap 공지 사항).
