/* 대한민국 지원금·수당 통합 계산기 (KR Benefit & Allowance Lab) — app.js
 * 2026-12-19 기준. 모든 계산은 브라우저 안에서만 이루어집니다.
 */
(function () {
  'use strict';

  /* =====================================================================
   * 1. 2026 constants (verified 2026-12-19)
   * ===================================================================== */

  // 근로장려금 (2025년 귀속 · 2026년 신청, 조세특례제한법 제100조의5)
  var EITC = {
    single: { limit: 22000000, flatStart: 4000000, flatEnd: 9000000, max: 1650000 },
    one:    { limit: 32000000, flatStart: 7000000, flatEnd: 14000000, max: 2850000 },
    dual:   { limit: 44000000, flatStart: 8000000, flatEnd: 17000000, max: 3300000 }
  };
  var CHILD_CREDIT = {
    one:  { limit: 70000000, flatUntil: 21000000, span: 49000000, maxPer: 1000000, minPer: 500000 },
    dual: { limit: 70000000, flatUntil: 25000000, span: 45000000, maxPer: 1000000, minPer: 500000 }
  };

  // 실업급여(구직급여) — 2026.1.1. 이후 이직자
  var UNEMP = {
    upperDaily: 68100,      // 기초일액 상한 113,500 × 60%
    baseWageCap: 113500,
    minWage2026: 10320,     // 2026년 최저임금 시간급
    minRate: 0.8,           // 하한 = 최저임금 × 80% × 1일 소정근로시간
    periods: [
      { id: 'lt1',  key: 'periodLt1',  days: [120, 120] },
      { id: '1to3', key: 'period1to3', days: [150, 180] },
      { id: '3to5', key: 'period3to5', days: [180, 210] },
      { id: '5to10', key: 'period5to10', days: [210, 240] },
      { id: 'ge10', key: 'periodGe10', days: [240, 270] }
    ]
  };

  // 출산·육아 수당 2026
  var FAMILY = {
    firstMeet: { first: 2000000, second: 3000000 },
    parentBenefit: { age0: 1000000, age1: 500000 },
    daycareFee: { age0: 584000, age1: 515000 },
    parentCashDaycare: { age0: 416000, age1: 0 },
    homeAllow: 100000,
    childAllowBase: { metro: 100000, nonmet: 105000, depopPref: 110000, depopSpec: 120000 },
    voucherBonus: 10000
  };

  // 국가장학금 2026 — 4인 가구 기준 중위소득 6,494,738원
  var SCH_MEDIAN = 6494738;
  var SCH_BANDS = [
    { id: 'basic', max: null, pctLabel: null },
    { id: 'b1', max: 1948421, pct: 30 },
    { id: 'b2', max: 3247369, pct: 50 },
    { id: 'b3', max: 4546317, pct: 70 },
    { id: 'b4', max: 5845264, pct: 90 },
    { id: 'b5', max: 6494738, pct: 100 },
    { id: 'b6', max: 8443159, pct: 130 },
    { id: 'b7', max: 9742107, pct: 150 },
    { id: 'b8', max: 12989476, pct: 200 },
    { id: 'b9', max: 19484214, pct: 300 },
    { id: 'b10', max: null, pct: null, over: true }
  ];
  var SCH_BASIC_DEDUCTION = 69000000;
  var SCH_GENERAL_RATE = 0.0139; // 일반재산·자동차 월 환산율
  var SCH_FINANCE_RATE = 0.0209; // 금융재산 월 환산율
  var SCH_LIMITS = {
    general: { basic: Infinity, b1: 6000000, b2: 6000000, b3: 6000000, b4: 4400000, b5: 4400000, b6: 4400000, b7: 3600000, b8: 3600000, b9: 1000000, b10: 0 },
    multi12: { basic: Infinity, b1: 6100000, b2: 6100000, b3: 6100000, b4: 5050000, b5: 5050000, b6: 5050000, b7: 4650000, b8: 4650000, b9: 1350000, b10: 0 },
    multi3:  { basic: Infinity, b1: Infinity, b2: Infinity, b3: Infinity, b4: Infinity, b5: Infinity, b6: Infinity, b7: Infinity, b8: Infinity, b9: 2000000, b10: 0 }
  };
  var SCH_TYPES = ['general', 'multi12', 'multi3'];
  var SCH_GROUPS = [
    { id: 'gBasic', bands: ['basic'] },
    { id: 'g1to3', bands: ['b1', 'b2', 'b3'] },
    { id: 'g4to6', bands: ['b4', 'b5', 'b6'] },
    { id: 'g7to8', bands: ['b7', 'b8'] },
    { id: 'g9', bands: ['b9'] },
    { id: 'g10', bands: ['b10'] }
  ];

  // 주요 지원금 빠른 비교
  var COMPARE_ROWS = [
    {
      cat: 'work',
      name: { ko: '근로장려금', en: 'Earned Income Tax Credit' },
      target: { ko: '총소득 단독 2,200만 · 홑벌이 3,200만 · 맞벌이 4,400만 원 미만, 재산 2.4억 원 미만', en: 'Income under ₩22M single / ₩32M single earner / ₩44M dual earner; assets under ₩240M' },
      benefit: { ko: '단독 최대 165만 · 홑벌이 285만 · 맞벌이 330만 원 (점증·평탄·점감)', en: 'Up to ₩1.65M single / ₩2.85M single earner / ₩3.3M dual earner' },
      where: { ko: '국세청 홈택스 · 2026.5.1~6.1 정기 신청 (기한 후 12.1까지)', en: 'NTS Hometax · regular filing 1 May–1 Jun 2026 (late until 1 Dec)' }
    },
    {
      cat: 'work',
      name: { ko: '자녀장려금', en: 'Child Tax Credit' },
      target: { ko: '18세 미만 부양자녀가 있는 홑벌이·맞벌이, 총소득 7,000만 원 미만, 재산 2.4억 원 미만', en: 'Single- or dual-earner households with children under 18; income under ₩70M; assets under ₩240M' },
      benefit: { ko: '자녀 1명당 최소 50만 ~ 최대 100만 원', en: '₩500,000–₩1,000,000 per child' },
      where: { ko: '국세청 홈택스 · 근로장려금과 함께 한 번에 신청', en: 'NTS Hometax · filed together with the EITC' }
    },
    {
      cat: 'work',
      name: { ko: '실업급여(구직급여)', en: 'Unemployment benefit (jobseeker)' },
      target: { ko: '이직 전 18개월 중 피보험 단위기간 180일 이상, 비자발적 이직, 재취업 활동', en: '180+ insured days in the prior 18 months, involuntary separation, active job search' },
      benefit: { ko: '1일 상한 68,100원 · 하한 66,048원(8시간 기준), 120~270일', en: 'Up to ₩68,100/day, at least ₩66,048/day (8h), 120–270 days' },
      where: { ko: '고용24 · 이직 후 실업 신고 (7일 대기기간)', en: 'Work24 · report unemployment after leaving (7-day waiting period)' }
    },
    {
      cat: 'work',
      name: { ko: '국민취업지원제도 Ⅰ유형', en: 'National Employment Program Type I' },
      target: { ko: '만 15~69세, 중위소득 60% 이하, 재산 4억 원 이하(청년 5억), 취업경험 100일·800시간 이상', en: 'Age 15–69, income ≤60% of median, assets ≤₩400M (₩500M youth), 100 days/800 hours work experience' },
      benefit: { ko: '구직촉진수당 월 60만 원 × 6개월 + 부양가족 1인당 10만 원(최대 40만 원)', en: '₩600,000/month × 6 months + ₩100,000 per dependent (up to ₩400,000)' },
      where: { ko: '고용24 · 고용복지+센터', en: 'Work24 · Employment Welfare Plus Centre' }
    },
    {
      cat: 'work',
      name: { ko: '국민취업지원제도 Ⅱ유형', en: 'National Employment Program Type II' },
      target: { ko: '특정계층(기초수급자·여성가구주 등), 청년, 중장년(중위소득 100% 이하)', en: 'Specific groups (basic recipients, female heads of household, etc.), youth, middle-aged (≤100% of median)' },
      benefit: { ko: '참여수당 15만 원 + 3~10만 원, 참여장려수당 월 2만 원(최대 5회) 등', en: '₩150,000 participation allowance + ₩30,000–₩100,000, ₩20,000/month activity allowance (up to 5 times)' },
      where: { ko: '고용24 · 고용복지+센터', en: 'Work24 · Employment Welfare Plus Centre' }
    },
    {
      cat: 'work',
      name: { ko: '실업크레딧', en: 'Unemployment Credit (pension)' },
      target: { ko: '18세 이상 60세 미만 구직급여 수급자(재산 6억·종합소득 1,680만 원 미만)', en: 'Jobseeker benefit recipients aged 18–59 (assets under ₩600M, other income under ₩16.8M)' },
      benefit: { ko: '인정소득(최대 월 70만 원)의 국민연금 보험료 75% 국고 지원, 생애 최대 12개월', en: '75% of the pension premium on recognized income (up to ₩700,000/month), max 12 months in a lifetime' },
      where: { ko: '고용24 · 국민연금공단 · 구직급여 신청 시 함께 신청', en: 'Work24 · NPS · apply together with the jobseeker benefit' }
    },
    {
      cat: 'senior',
      name: { ko: '기초연금', en: 'Basic Pension' },
      target: { ko: '만 65세 이상, 소득인정액 단독 월 247만 원 · 부부 395.2만 원 이하', en: 'Age 65+, assessed income ≤₩2.47M single / ≤₩3.952M couple per month' },
      benefit: { ko: '단독 최대 월 349,700원 · 부부 최대 월 559,520원', en: 'Up to ₩349,700/month single, ₩559,520/month couple' },
      where: { ko: '읍면동 행정복지센터 · 복지로 · 국민연금공단', en: 'Community centre · Bokjiro · NPS' }
    },
    {
      cat: 'family',
      name: { ko: '부모급여', en: 'Parental Benefit' },
      target: { ko: '만 2세 미만(0~23개월) 모든 아동 (소득 기준 없음)', en: 'All children under 24 months (no income test)' },
      benefit: { ko: '0세 월 100만 원 · 1세 월 50만 원 (어린이집 이용 시 차액)', en: '₩1,000,000/month at age 0, ₩500,000 at age 1 (balance only if in daycare)' },
      where: { ko: '복지로 · 정부24 · 읍면동 행정복지센터 (출생 60일 내 신청)', en: 'Bokjiro · Gov24 · community centre (apply within 60 days of birth)' }
    },
    {
      cat: 'family',
      name: { ko: '아동수당', en: 'Child Allowance' },
      target: { ko: '2026년 만 9세 미만 아동 (소득 기준 없음)', en: 'Children under 9 in 2026 (no income test)' },
      benefit: { ko: '월 10만 원(수도권) · 10.5만 원(비수도권) · 11만~12만 원(인구감소지역) + 상품권 시 1만 원', en: '₩100,000 (capital) · ₩105,000 (non-capital) · ₩110,000–₩120,000 (depopulation areas) + ₩10,000 voucher bonus' },
      where: { ko: '복지로 · 정부24 · 읍면동 행정복지센터', en: 'Bokjiro · Gov24 · community centre' }
    },
    {
      cat: 'family',
      name: { ko: '첫만남이용권', en: 'First-Meeting Voucher' },
      target: { ko: '2024년 1월 1일 이후 출생아', en: 'Children born on or after 1 Jan 2024' },
      benefit: { ko: '첫째 200만 원 · 둘째 이상 300만 원 (국민행복카드 바우처)', en: '₩2,000,000 first child · ₩3,000,000 second or later (card voucher)' },
      where: { ko: '복지로 · 정부24 · 출생신고 시 원스톱 신청', en: 'Bokjiro · Gov24 · one-stop at birth registration' }
    },
    {
      cat: 'family',
      name: { ko: '가정양육수당', en: 'Home-Care Allowance' },
      target: { ko: '어린이집·유치원을 이용하지 않는 24~86개월 미만 아동', en: 'Children aged 24–85 months not attending daycare or kindergarten' },
      benefit: { ko: '월 10만 원', en: '₩100,000/month' },
      where: { ko: '복지로 · 읍면동 행정복지센터 (부모급여 종료 후 자동 전환)', en: 'Bokjiro · community centre (switches automatically after parental benefit)' }
    },
    {
      cat: 'edu',
      name: { ko: '국가장학금 (Ⅰ유형·다자녀)', en: 'National Scholarship (Type I · multi-child)' },
      target: { ko: '학자금 지원구간 1~9구간 대학생 (4인 가구 기준 소득인정액 19,484,214원 이하)', en: 'University students in aid bands 1–9 (assessed income ≤₩19,484,214 for a 4-person household)' },
      benefit: { ko: 'Ⅰ유형 1~3구간 연 600만 원 등 · 다자녀 셋째 이상은 8구간까지 등록금 전액', en: 'Type I: up to ₩6,000,000/yr for bands 1–3; 3rd+ child: full tuition up to band 8' },
      where: { ko: '한국장학재단 kosaf.go.kr · 학기별 신청', en: 'Korea Student Aid Foundation kosaf.go.kr · apply each semester' }
    }
  ];

  /* =====================================================================
   * 2. i18n
   * ===================================================================== */

  var META_TEXT = {
    ko: {
      title: '대한민국 지원금·수당 통합 계산기 2026 — 근로장려금·실업급여·육아수당·국가장학금 | KR Benefit & Allowance Lab',
      desc: '2026년 기준 근로·자녀장려금, 실업급여(구직급여), 출산·육아 수당, 국가장학금(학자금 지원구간), 주요 지원금 비교까지 한 화면에서 계산합니다. 모든 계산은 브라우저 안에서 이루어지며 입력한 값은 전송되지 않습니다.'
    },
    en: {
      title: 'KR Benefit & Allowance Lab 2026 — EITC, Unemployment, Childcare & Scholarship Calculators',
      desc: '2026 Korean benefit calculators: Earned Income & Child Tax Credit, unemployment benefit, birth and childcare allowances, national scholarship (aid bands) and a quick comparison of major benefits — all in your browser.'
    }
  };

  var I18N = {
    ko: {
      skipLink: '본문으로 건너뛰기',
      brand: '대한민국 지원금·수당 통합 계산기',
      brandTag: 'KR Benefit & Allowance Lab · 2026 기준',
      themeDark: '다크',
      themeLight: '라이트',
      heroKicker: '2026년 기준 · 법령 확인일 2026-12-19',
      heroTitle: '내가 받을 수 있는 지원금, 1분 만에 확인하세요',
      heroSub: '근로·자녀장려금, 실업급여, 출산·육아 수당, 국가장학금, 그리고 주요 지원금 비교까지 — 모든 계산은 브라우저 안에서 이루어지며 입력한 값은 어디에도 전송되지 않습니다.',
      heroChip1: '근로·자녀장려금 2025년 귀속',
      heroChip2: '실업급여 2026',
      heroChip3: '출산·육아 2026',
      heroChip4: '국가장학금 2026',
      heroNotice: '모의 계산 참고용입니다. 실제 지급액·선정 여부는 국세청 홈택스, 고용24, 복지로, 한국장학재단의 심사 기준에 따릅니다.',
      tabEarned: '근로·자녀장려금',
      tabEarnedSub: '2025년 귀속 · 2026년 신청',
      tabUnemployment: '실업급여',
      tabUnemploymentSub: '구직급여 · 2026년',
      tabFamily: '출산·육아 수당',
      tabFamilySub: '2026년',
      tabCompare: '지원금 빠른 비교',
      tabCompareSub: '공식 신청처',
      tabScholarship: '국가장학금',
      tabScholarshipSub: '2026년 학자금 지원구간',
      formTitle: '조건 입력',
      resultBadge: '예상 결과',
      copySummary: '결과 요약 복사',
      printSummary: '인쇄',

      earnedTitle: '근로·자녀장려금 모의 계산',
      earnedLead: '2025년 귀속 소득으로 2026년에 신청하는 근로장려금·자녀장려금을 조세특례제한법 산식에 따라 계산합니다. 가구 유형과 부부합산 총급여액 등을 입력하면 점증·평탄·점감 구간과 재산·신청 구분 감액을 실시간으로 반영합니다.',
      earnedHousehold: '가구 유형',
      hhSingle: '단독',
      hhOne: '홑벌이',
      hhDual: '맞벌이',
      earnedHouseholdHint: '단독: 배우자·부양자녀·70세 이상 직계존속 없음 · 홑벌이: 배우자(총급여 300만 미만) 또는 부양자녀·직계존속이 있음 · 맞벌이: 부부 각각 총급여 300만 원 이상',
      earnedIncomeLabel: '부부 합산 총급여액 등 (원)',
      earnedIncomeHint: '근로소득 총급여 + 사업·종교인 소득(사업소득은 업종별 조정률 적용 후). 소득 기준금액: 단독 2,200만 / 홑벌이 3,200만 / 맞벌이 4,400만 원 미만',
      earnedChildrenLabel: '18세 미만 부양자녀 수',
      earnedChildrenHint: '자녀장려금은 자녀 1명당 최소 50만 원 ~ 최대 100만 원입니다.',
      earnedPropertyLabel: '가구원 합산 재산 (2025.6.1 기준, 부채 차감 없음)',
      propUnder: '1.7억 원 미만 · 감액 없음',
      propMid: '1.7억 ~ 2.4억 원 미만 · 50% 감액',
      propOver: '2.4억 원 이상 · 지급 제외',
      earnedApplyLabel: '신청 구분',
      applyRegular: '정기 신청 100%',
      applyLate: '기한 후 신청 95%',
      earnedSingleParentNote: '배우자 없이 18세 미만 부양자녀가 있는 가구는 홑벌이 가구로 분류됩니다. ‘홑벌이’를 선택하면 자녀장려금도 함께 계산됩니다.',
      earnedResultTitle: '근로·자녀장려금 예상 수령액',
      earnedTotalLabel: '합계 예상 수령액',
      earnedEitc: '근로장려금',
      earnedChild: '자녀장려금',
      earnedDeduction: '감액',
      earnedResultNote: '조세특례제한법 제100조의5 산식과 시행령 별표 11 산정표를 바탕으로 한 추정치입니다(산정표는 10만 원 구간이라 수만 원 차이가 날 수 있음). 실제 지급액은 국세청 홈택스 심사 결과에 따릅니다.',
      earnedFact1: '소득 기준(2025년 부부합산 총소득): 단독 2,200만 · 홑벌이 3,200만 · 맞벌이 4,400만 원 미만. 자녀장려금은 홑벌이·맞벌이 7,000만 원 미만.',
      earnedFact2: '재산 1.7억~2.4억 원 미만은 산정액의 50%만, 2.4억 원 이상은 지급 제외(부채 차감 없음).',
      earnedFact3: '신청: 2026.5.1~6.1 정기 신청(8월 27일 지급 예정) · 2026.6.2~12.1 기한 후 신청(산정액의 95% 지급).',
      earnedFact4: '신청은 국세청 홈택스, 모바일 안내문, ARS(1544-9944)에서 할 수 있습니다. 최소 3만 원부터 지급됩니다.',

      earnedStatusOut: '소득 기준 초과 — 지급 대상이 아닙니다',
      earnedStatusPropOver: '재산 2.4억 원 이상 — 지급 제외',
      earnedStatusChildOnly: '근로장려금 소득 기준 초과 · 자녀장려금만 해당',
      earnedStatusChildOver: '근로장려금 대상 · 자녀장려금 소득 기준 초과',
      earnedStatusOk: '대상 범위 · {tier} 구간',
      tierInc: '점증',
      tierFlat: '평탄',
      tierDec: '점감',
      earnedNotEligible: '대상 아님',
      earnedLimitText: '{v} 미만',
      earnedNoDed: '없음',
      earnedBreakdownTitle: '계산 내역',
      erHousehold: '가구 유형',
      erIncome: '부부 합산 총급여액 등',
      erLimit: '적용 소득 기준금액',
      erPhase: '적용 구간',
      erEitc: '근로장려금',
      erEitcRaw: '근로장려금 산정액 (감액 전)',
      erPropertyDed: '재산 감액 (50%)',
      erPropertyLimit: '재산 기준 (2.4억 원 이상)',
      earnedExcluded: '지급 제외',
      erLateDed: '기한 후 신청 감액 (5%)',
      erEitcFinal: '근로장려금 최종',
      erChildGroup: '자녀장려금',
      erChildRaw: '자녀장려금 산정액 (감액 전)',
      erChildDed: '자녀장려금 감액 (재산·기한 후)',
      erChildFinal: '자녀장려금 최종',
      erTotal: '합계 예상 수령액',
      earnedNoChild: '부양자녀 없음',
      earnedChildFamilyOnly: '홑벌이·맞벌이 가구만 대상',
      earnedChildIncomeOver: '소득 7,000만 원 이상 — 대상 아님',
      earnedChildSub: '자녀 {n}명 × {v}',
      earnedEitcSubRaw: '산정액 {v}',
      earnedMinRuleInc: '최소 지급액 규칙 적용 (→ {v})',
      earnedMinRuleDec: '최소 지급액 규칙 적용 (→ {v})',
      earnedPropDedPart: '재산 50% {v}',
      earnedLateDedPart: '기한 후 5% {v}',

      unempTitle: '실업급여(구직급여) 모의 계산',
      unempLead: '2026년 1월 1일 이후 이직자 기준입니다. 퇴직 전 3개월 임금과 1일 소정근로시간, 나이, 고용보험 가입기간을 입력하면 1일 구직급여액(상·하한 적용)과 소정급여일수, 총 예상 수령액을 계산합니다.',
      unempModeLabel: '임금 입력 방식',
      modeMonthly: '월급으로 입력',
      modeTotal: '3개월 총액으로 입력',
      unempAmountLabelMonthly: '퇴직 전 3개월 평균 월급 (세전, 원)',
      unempAmountLabelTotal: '퇴직 전 3개월 임금 총액 (세전, 원)',
      unempAmountHint: '기본급·수당·상여금 해당분을 포함한 세전 금액. 월급으로 입력하면 ×3을 3개월 임금 총액으로 봅니다.',
      unempDaysLabel: '3개월 총일수 (달력일)',
      unempDaysHint: '퇴직일 이전 3개월의 달력 일수(보통 89~92일). 모르면 91일 그대로 두어도 됩니다.',
      unempHoursLabel: '1일 소정근로시간',
      hour8: '8시간 (주 40시간 전일제)',
      hour7: '7시간',
      hour6: '6시간',
      hour5: '5시간',
      hour4: '4시간',
      hour3: '3시간',
      hour2: '2시간',
      hour1: '1시간',
      unempAgeLabel: '이직일 현재 나이 · 장애 여부',
      ageUnder50: '50세 미만',
      ageOver50: '50세 이상 · 장애인',
      unempPeriodLabel: '고용보험 가입기간',
      periodLt1: '1년 미만',
      period1to3: '1년 이상 ~ 3년 미만',
      period3to5: '3년 이상 ~ 5년 미만',
      period5to10: '5년 이상 ~ 10년 미만',
      periodGe10: '10년 이상',
      unempResultTitle: '실업급여(구직급여) 예상 수령액',
      unempDailyLabel: '1일 구직급여액',
      unempMetricTotal: '총 예상 수령액',
      unempMetricDays: '소정급여일수',
      unempMetricMonth: '30일 환산 월액',
      unempMonthSub: '1일액 × 30일',
      unempMetricAvg: '1일 평균임금',
      unempAvgSub: '3개월 임금 총액 ÷ 총일수',
      unempResultNote: '2026.1.1. 이후 이직자 기준(상한 68,100원/일 = 기초일액 상한 113,500원 × 60%, 하한 10,320원 × 80% × 1일 소정근로시간)입니다. 통상임금이 평균임금보다 크면 기초일액이 달라지고, 수급자격·소정급여일수는 고용24와 관할 고용센터 심사에 따릅니다.',
      unempTableTitle: '소정급여일수 표 (고용보험법 별표 1)',
      unempTableNote: '굵게 표시된 칸이 현재 선택한 조건입니다. 소정급여일수는 이직일 현재 나이와 고용보험 피보험기간으로 정해집니다.',
      unempFact1: '1일 상한액 68,100원(기초일액 상한 113,500원 × 60%), 기초일액이 이보다 크면 상한액을 적용합니다.',
      unempFact2: '1일 하한액 = 2026년 최저임금 10,320원 × 80% × 1일 소정근로시간. 8시간이면 66,048원입니다.',
      unempFact3: '소정급여일수는 120~270일. 실업 신고 후 첫 7일은 대기기간이며, 이직일 다음 날부터 12개월 안에 받아야 합니다.',
      unempFact4: '수급 요건: 이직 전 18개월 중 피보험 단위기간 180일 이상, 비자발적 이직, 적극적인 재취업 활동. 신청은 고용24·고용센터.',
      uBadgeUpper: '상한액 적용',
      uBadgeLower: '하한액 적용',
      uBadgeMid: '평균임금 60% 적용',
      uBreakdownTitle: '계산 내역',
      urTotal3: '3개월 임금 총액',
      urDays: '3개월 총일수',
      urAvg: '1일 평균임금',
      urRaw: '평균임금 × 60%',
      urLower: '하한액 ({h}시간 기준)',
      urUpper: '상한액',
      urDaily: '적용 1일 구직급여액',
      urCount: '소정급여일수',
      urMonth: '30일 환산 월액',
      urTotal: '총 예상 수령액',
      uDaysUnit: '일',
      uDaysSub: '{age} · {period}',
      uTableHeadPeriod: '고용보험 가입기간',
      uTableHeadUnder: '50세 미만',
      uTableHeadOver: '50세 이상·장애인',

      familyTitle: '출산·육아 수당 모의 계산 (2026년)',
      familyLead: '출생 순위, 자녀 나이, 양육 형태, 거주 지역을 고르면 첫만남이용권·부모급여·아동수당·가정양육수당·어린이집 보육료를 합산해 이번 달 현금 수령액과 첫 2년(0~23개월) 총 지원액을 보여줍니다.',
      familyOrderLabel: '출생 순위',
      orderFirst: '첫째',
      orderSecond: '둘째 이상',
      familyAgeLabel: '자녀 나이',
      age0: '0세 (0~11개월)',
      age1: '1세 (12~23개월)',
      age2: '24개월 ~ 만 8세 (아동수당 대상)',
      familyCareLabel: '양육 형태',
      careHome: '가정양육',
      careDaycare: '어린이집 이용',
      familyRegionLabel: '거주 지역 (아동수당 지역별 추가 지급)',
      regionMetro: '수도권 · 월 10만 원',
      regionNonmet: '비수도권 일반 · 월 10만 5천 원',
      regionDepopPref: '인구감소지역 우대 · 월 11만 원',
      regionDepopSpec: '인구감소지역 특별 · 월 12만 원',
      familyVoucherLabel: '아동수당을 지역사랑상품권으로 받음 (+1만 원 · 인구감소지역만)',
      familyVoucherHint: '지역사랑상품권 추가 지급은 인구감소지역 우대·특별 지역에서만 받을 수 있습니다.',
      familyResultTitle: '출산·육아 수당 예상 수령액',
      familyMonthlyCashLabel: '이번 달 현금 수령액',
      familyParentCash: '부모급여 (현금)',
      familyChildAllow: '아동수당',
      familyHomeAllow: '가정양육수당',
      familyDaycare: '보육료 바우처',
      familyFirstMeet: '첫만남이용권 (출생 시 1회)',
      familyTwoYearLabel: '첫 2년(출생~24개월) 총 예상 지원액',
      familyResultNote: '아동수당·부모급여·첫만남이용권은 소득 기준 없이 지급됩니다. 첫 2년 합계는 현재 선택한 양육 형태와 지역이 0~23개월 동안 그대로 이어진다고 가정한 값이며, 지자체 추가 지원·보육료 단가 변동은 반영하지 않았습니다.',
      familyFact1: '첫만남이용권: 첫째 200만 원, 둘째 이상 300만 원. 국민행복카드 바우처로 출생일부터 2년 안에 사용합니다.',
      familyFact2: '부모급여: 0세 월 100만 원, 1세 월 50만 원. 어린이집 이용 시 0세는 보육료 58.4만 원을 뺀 41.6만 원, 1세는 차액이 없습니다(보육료 51.5만 원은 별도 바우처).',
      familyFact3: '아동수당: 2026년 만 9세 미만, 월 10만 원(수도권) · 10.5만 원(비수도권) · 11만~12만 원(인구감소지역), 지역사랑상품권 수령 시 +1만 원.',
      familyFact4: '가정양육수당: 어린이집·유치원을 이용하지 않는 24~86개월 미만 아동에게 월 10만 원. 부모급여와 중복되지 않습니다.',
      fBreakdownTitle: '지원 내역',
      frParent: '부모급여 (현금)',
      frChild: '아동수당',
      frHome: '가정양육수당',
      frDaycare: '어린이집 보육료 바우처 (월)',
      frMonthly: '월 현금 합계',
      frMonthlyTotal: '월 현금 + 보육료 바우처',
      frFirstMeet: '첫만남이용권 (1회)',
      frTwoYearCash: '첫 2년 현금 합계',
      frTwoYearVoucher: '첫 2년 보육료 바우처',
      frTwoYearTotal: '첫 2년 총 지원액',
      fParentSub0Home: '0세 · 월 100만 원',
      fParentSub0Day: '차액 41.6만 원 (보육료 58.4만 원 제외)',
      fParentSub1Home: '1세 · 월 50만 원',
      fParentSub1Day: '차액 없음 (보육료 51.5만 원 별도)',
      fParentSub2: '부모급여 대상 아님 (24개월 이상)',
      fAllowSub: '2026년 만 9세 미만 · 월 {v}{extra}',
      fVoucherIncluded: ' (상품권 +1만 원 포함)',
      fHomeSubOn: '24개월 이상 가정양육',
      fHomeSubOff: '해당 없음',
      fDaycareSub0: '0세 어린이집 보육료',
      fDaycareSub1: '1세 어린이집 보육료',
      fDaycareSub2: '24개월 이상 어린이집(보육료 단가 미반영)',
      fDaycareSubOff: '어린이집 미이용',
      fFirstMeetPassed: '— (출생 시 지급 구간)',
      fTwoYearSplit: '현금 {cash} + 바우처·보육료 {voucher}',
      fStatus: '{age} · {care} · {region}',
      ageShort0: '0세',
      ageShort1: '1세',
      ageShort2: '24개월~만 8세',
      regionShortMetro: '수도권',
      regionShortNonmet: '비수도권',
      regionShortDepopPref: '인구감소 우대',
      regionShortDepopSpec: '인구감소 특별',

      compareTitle: '주요 지원금 빠른 비교 & 공식 신청처',
      compareLead: '2026년 기준으로 자주 찾는 지원금을 대상·금액·신청처 중심으로 한 표에 정리했습니다. 분야별로 걸러서 보고, 아래 공식 신청처에서 실제 신청·조회를 하세요.',
      filterAll: '전체',
      filterWork: '일·소득',
      filterFamily: '출산·육아',
      filterSenior: '노후',
      filterEdu: '대학생',
      colProgram: '지원금',
      colTarget: '대상 · 기준',
      colBenefit: '2026년 지원 내용',
      colWhere: '신청처 · 시기',
      compareNote: '금액·기준은 2026-12-19 확인 기준이며 실제 지급은 각 기관의 심사에 따릅니다. 제도의 세부 조건은 각 공식 사이트에서 확인하세요.',
      officialNo: 'OFFICIAL',
      officialTitle: '공식 신청처 · 조회 사이트',
      officialLead: '모든 링크는 공식 사이트로 새 창에서 열립니다. 신청·조회는 본인 인증이 필요합니다.',
      official1Name: '국세청 홈택스',
      official1Desc: '근로·자녀장려금 신청·조회, 소득·재산 확인',
      official2Name: '고용24',
      official2Desc: '실업급여(구직급여) 신청, 국민취업지원제도, 실업크레딧',
      official3Name: '복지로',
      official3Desc: '부모급여·아동수당·첫만남이용권·기초연금 신청',
      official4Name: '한국장학재단',
      official4Desc: '국가장학금 신청, 학자금 지원구간 확인',
      official5Name: '정부24',
      official5Desc: '보조금24 맞춤형 지원금 조회, 부모급여 온라인 신청',
      official6Name: '국민연금공단',
      official6Desc: '기초연금 신청·확인, 실업크레딧 신청',

      schTitle: '국가장학금 모의 계산 (2026년)',
      schLead: '가구의 월 소득인정액으로 학자금 지원구간을 모의 산출하거나, 지원구간을 직접 골라 2026년 국가장학금(Ⅰ유형·다자녀) 예상 지원액과 본인 부담금을 계산합니다. 경곗값은 2026년 4인 가구 기준 중위소득 6,494,738원의 비율로 산정한 값입니다.',
      schModeLabel: '지원구간 입력 방식',
      schModeCalc: '소득인정액 모의 산출',
      schModeDirect: '지원구간 직접 선택',
      schCalcTitle: '우리 집 소득인정액 모의 산출',
      schIncomeLabel: '가구 월 소득평가액 (원)',
      schAssetsLabel: '일반재산·자동차 (원)',
      schFinanceLabel: '금융재산 (원)',
      schDebtLabel: '부채 (원)',
      schBasicLabel: '기초생활수급자·차상위계층 (수급자격 확인 시 등록금 전액)',
      schCalcHint: '일반재산·자동차는 기본재산공제 6,900만 원을 뺀 뒤 월 1.39%, 금융재산은 월 2.09%의 재산 환산율을 적용합니다. 부채는 일반재산·자동차에서 먼저 차감합니다.',
      schBandLabel: '학자금 지원구간',
      schBandBasic: '기초·차상위 (수급자격 확인 시 전액)',
      schBand1: '1구간 · 1,948,421원 이하 (30%)',
      schBand2: '2구간 · 3,247,369원 이하 (50%)',
      schBand3: '3구간 · 4,546,317원 이하 (70%)',
      schBand4: '4구간 · 5,845,264원 이하 (90%)',
      schBand5: '5구간 · 6,494,738원 이하 (100%)',
      schBand6: '6구간 · 8,443,159원 이하 (130%)',
      schBand7: '7구간 · 9,742,107원 이하 (150%)',
      schBand8: '8구간 · 12,989,476원 이하 (200%)',
      schBand9: '9구간 · 19,484,214원 이하 (300%)',
      schBand10: '10구간 · 19,484,214원 초과 (지원 제외)',
      schTypeLabel: '학생 구분',
      schTypeGeneral: '일반 (국가장학금 Ⅰ유형)',
      schTypeMulti12: '다자녀 첫째·둘째',
      schTypeMulti3: '다자녀 셋째 이상',
      schTuitionModeLabel: '등록금 입력 기준',
      tuitionAnnual: '연간 등록금',
      tuitionSemester: '학기 등록금',
      schTuitionHint: '연간 등록금은 학기당 1/2씩 나누어 지급됩니다. 학기 등록금으로 입력하면 ×2를 연간 등록금으로 봅니다.',
      schTuitionLabelAnnual: '연간 등록금 (원)',
      schTuitionLabelSemester: '학기 등록금 (원)',
      schResultTitle: '국가장학금 예상 지원액',
      schSupportLabel: '예상 국가장학금 (연간)',
      schMetricSemester: '학기당 예상 지원액',
      schMetricSemesterSub: '연간 지원액 × 1/2',
      schMetricLimit: '연간 지원한도',
      schMetricSelfAnnual: '본인 부담금 (연간)',
      schSelfSub: '등록금 − 예상 지원액',
      schMetricSelfSemester: '본인 부담금 (학기)',
      schSelfSemSub: '등록금(학기) − 학기 지원액',
      schNote: '모의 계산 참고용입니다. 실제 학자금 지원구간과 국가장학금 지원 여부·금액은 한국장학재단(kosaf.go.kr)이 가구원 수별 경곗값과 심사 기준으로 결정합니다. 성적 기준(직전 학기 12학점 이상·80점 이상, 신입생 등 예외)도 함께 확인하세요.',
      schThresholdTitle: '2026년 학자금 지원구간 경곗값 (4인 가구 기준)',
      schThresholdNote: '2026년 4인 가구 기준 중위소득 6,494,738원의 비율로 산정한 월 소득인정액 경곗값입니다. 현재 예상 구간이 강조 표시됩니다.',
      schAmountTableTitle: '2026년 국가장학금 지원 단가 (등록금 범위 내)',
      sch2027Note: '2027학년도 1학기부터 1~3구간→가, 4~6구간→나, 7~8구간→다, 9구간→라, 10구간→마 5개 구간으로 개편될 예정이며 지원금액은 동일합니다.',
      schFact1: '성적 기준: 직전 학기 12학점 이상, 80점(백분위) 이상이 원칙입니다. 신입생·편입생·재입학생의 첫 학기 등은 성적 기준에서 예외가 있습니다.',
      schFact2: '학자금 지원구간 경곗값은 가구원 수에 따라 다릅니다. 이 계산기는 2026년 4인 가구 기준(중위소득 6,494,738원)을 적용합니다.',
      schFact3: '국가장학금은 학기당 1/2씩 등록금 범위 내에서 지급됩니다. 실제 지원은 한국장학재단 심사, 가구원 동의, 서류 제출에 따릅니다.',
      schKosafLink: '한국장학재단 kosaf.go.kr에서 공식 기준 확인',
      bandBasic: '기초·차상위',
      band1: '1구간',
      band2: '2구간',
      band3: '3구간',
      band4: '4구간',
      band5: '5구간',
      band6: '6구간',
      band7: '7구간',
      band8: '8구간',
      band9: '9구간',
      band10: '10구간',
      schBandPctBasic: '수급자격 확인 시 전액',
      schBandPct1: '30% 이하',
      schBandPct2: '50% 이하',
      schBandPct3: '70% 이하',
      schBandPct4: '90% 이하',
      schBandPct5: '100% 이하',
      schBandPct6: '130% 이하',
      schBandPct7: '150% 이하',
      schBandPct8: '200% 이하',
      schBandPct9: '300% 이하',
      schBandPct10: '300% 초과 · 지원 제외',
      schBadge: '{band} · {pct}',
      schBadgeBasic: '기초·차상위 · 수급자격 확인 시 전액',
      schBadge10: '10구간 · 300% 초과 (지원 제외)',
      schBreakdownTitle: '지원금 계산 내역',
      schAssessedTitle: '소득인정액 모의 산출 내역',
      srMode: '입력 방식',
      srAssessed: '예상 월 소득인정액',
      srBand: '예상 지원구간',
      srType: '학생 구분',
      srTuition: '등록금 (연간)',
      srLimit: '연간 지원한도',
      srFormula: '계산식',
      srFormulaFull: '등록금 전액 지원 = {s}',
      srFormulaVal: 'min(등록금 {t}, 한도 {l}) = {s}',
      srSupportAnnual: '예상 지원액 (연간)',
      srSupportSem: '예상 지원액 (학기)',
      srSelfAnnual: '본인 부담금 (연간)',
      srSelfSem: '본인 부담금 (학기)',
      srIncome: '월 소득평가액',
      srGeneral: '일반재산·자동차 환산액',
      srGeneralFormula: '(일반재산·자동차 {net} − 기본재산공제 69,000,000) × 1.39%',
      srGeneralZero: '기본재산공제 6,900만 원 이내 → 0원',
      srFinance: '금융재산 환산액',
      srFinanceFormula: '금융재산 {net} × 2.09%',
      srDebtRow: '부채 차감',
      srAssessedTotal: '예상 월 소득인정액',
      srBasicApplied: '기초생활수급자·차상위계층 선택 → 등록금 전액',
      schFull: '등록금 전액',
      schNone: '지원 제외',
      schLimitFull: '등록금 전액',
      schLimitSubPerSem: '학기 {v}',
      schTableBand: '구간',
      schTableThreshold: '월 소득인정액 경곗값',
      schTablePct: '중위소득 대비',
      schBelow: '이하',
      schOverText: '19,484,214원 초과',
      schBasicThreshold: '수급자격 확인 시 전액',
      schAmountThGroup: '지원구간',
      schAmountThGeneral: '일반 (Ⅰ유형)',
      schAmountThMulti12: '다자녀 첫째·둘째',
      schAmountThMulti3: '다자녀 셋째 이상',
      gBasic: '기초·차상위',
      g1to3: '1~3구간',
      g4to6: '4~6구간',
      g7to8: '7~8구간',
      g9: '9구간',
      g10: '10구간',
      schAmountCell: '연 {a} (학기 {s})',

      faqNo: 'FAQ',
      faqTitle: '자주 묻는 질문',
      faq1Q: '계산 결과만으로 실제 지원금을 받을 수 있나요?',
      faq1A: '아니요. 모든 결과는 2026-12-19 기준 법령을 반영한 모의 계산 참고용입니다. 실제 지급 여부와 금액은 국세청 홈택스, 고용24, 복지로, 한국장학재단의 심사 기준에 따릅니다.',
      faq2Q: '근로장려금은 소득이 적을수록 많이 받나요?',
      faq2A: '아닙니다. 소득이 늘면 금액이 증가하는 점증 구간, 최대액이 유지되는 평탄 구간, 다시 줄어드는 점감 구간이 있습니다. 예를 들어 단독가구는 400만 원 미만에서 점증하고 400만~900만 원에서 최대 165만 원, 900만~2,200만 원에서 점감합니다.',
      faq3Q: '입력한 소득·재산 정보는 어디로 전송되나요?',
      faq3A: '계산은 전부 브라우저 안에서 이루어지며 입력한 값은 어디에도 전송·저장되지 않습니다. 익명 페이지 조회와 버튼 클릭 통계만 Google Analytics(G-DNGVSZ3SN9)로 수집됩니다.',
      faq4Q: '스마트폰 홈 화면에 설치해 오프라인으로 쓸 수 있나요?',
      faq4A: '네. 브라우저의 “홈 화면에 추가” 또는 “앱 설치”를 선택하면 PWA로 설치됩니다. 페이지와 계산기가 기기에 캐시되어 인터넷이 없어도 계산기가 동작합니다.',
      faq5Q: '학자금 지원구간은 가구원 수에 따라 다른가요?',
      faq5A: '네. 이 계산기는 2026년 4인 가구 기준 중위소득 6,494,738원의 비율로 산정한 경곗값을 사용합니다. 실제 학자금 지원구간은 한국장학재단이 가구원 수별 기준으로 산정하므로 kosaf.go.kr에서 확인하세요.',

      gearNo: 'GEAR',
      gearTitle: '지원금·가계부 정리에 도움이 되는 생활 소품',
      gearSub: '서류 정리함, 사무용 계산기, 다용도 수납함, 라벨 프린터, 영수증·가계부 홀더 — 신청 서류와 가계부를 정리할 때 쓸 만한 소품을 알리익스프레스에서 골랐습니다.',
      gear1Cat: '문서 정리함',
      gear1Name: '5단 서류·편지 트레이 파일 정리함 (파일 홀더 포함)',
      gear1Desc: '세금·지원금 신청 서류와 고지서를 단별로 쌓아 두기 좋은 데스크용 5단 파일 트레이입니다.',
      gear2Cat: '사무용 계산기',
      gear2Name: '12자리 태양광·배터리 겸용 데스크 계산기',
      gear2Desc: '큰 LCD 화면과 12자리 표시로 가계부·급여·보험료를 계산하기 편한 사무용 계산기입니다.',
      gear3Cat: '다용도 수납함',
      gear3Name: '17칸 투명 스택형 다용도 수납함 (대형 1 + 소형 16)',
      gear3Desc: '영수증·영양제·문구·소품을 칸별로 나눠 담고 쌓아 둘 수 있는 투명 수납함입니다.',
      gear4Cat: '라벨 프린터',
      gear4Name: 'Marklife P15 미니 블루투스 열전사 라벨 프린터',
      gear4Desc: '서류철·수납함·가계부에 이름표를 붙일 수 있는 무잉크 휴대용 라벨 프린터입니다.',
      gear5Cat: '영수증·가계부 홀더',
      gear5Name: '라벨 포함 다층 영수증·청구서 정리 폴더 (아코디언 바인더)',
      gear5Desc: '카드 영수증과 청구서를 월별로 꽂아 두고 가계부와 함께 보관하기 좋은 폴더형 홀더입니다.',
      gearCta: '알리익스프레스에서 보기 ↗',
      disclosure: 'Disclosure: As an AliExpress Affiliate, we earn from qualifying purchases at no extra cost to you.',

      footerText1: '대한민국 지원금·수당 통합 계산기 — Everyday Smart Living이 만든 무료 도구',
      footerShop: 'Digital downloads & templates',
      footerShopNote: 'Printable planners, 4K wallpapers and video loops made by the same studio.',
      browseStore: 'Browse the whole store',
      footerAlso: 'Also from Everyday Smart Living',
      footerNote: '계산은 모두 브라우저 안에서 이루어지며 입력한 값은 어디에도 전송되지 않습니다. 상점 링크는 Gumroad, 제품 링크는 AliExpress로 연결되며 입력한 값은 그들과 공유되지 않습니다. 익명 페이지 조회·상호작용 통계만 Google Analytics(G-DNGVSZ3SN9)로 수집됩니다. 이 사이트는 정부 기관이 아니며 모의 계산 참고용입니다.',
      footerTagline: '받을 수 있는 혜택, 놓치지 마세요.',

      copiedMsg: '결과 요약이 클립보드에 복사되었습니다',
      copyFailedMsg: '복사하지 못했습니다. 화면의 내용을 직접 선택해 복사해 주세요.',
      summaryFooter: '※ 2026-12-19 기준 모의 계산 참고용 — 실제 지급액·선정 여부는 공식 기관 심사에 따릅니다. 대한민국 지원금·수당 통합 계산기 https://come0100-jpg.github.io/kr-benefit-calculator/',
      printInputs: '입력 조건',
      printResults: '계산 결과',
      printMeta: '2026-12-19 기준 모의 계산 · KR Benefit & Allowance Lab',
      printDisclaimer: '이 문서는 2026-12-19 기준 법령을 반영한 모의 계산 참고 자료입니다. 실제 지급액·선정 여부는 국세청 홈택스, 고용24, 복지로, 한국장학재단의 심사 기준에 따릅니다.'
    },

    en: {
      skipLink: 'Skip to content',
      brand: 'KR Benefit & Allowance Lab',
      brandTag: '대한민국 지원금·수당 통합 계산기 · 2026',
      themeDark: 'Dark',
      themeLight: 'Light',
      heroKicker: '2026 rules · verified 2026-12-19',
      heroTitle: 'Find out which Korean benefits you can claim — in one minute',
      heroSub: 'Earned Income & Child Tax Credits, unemployment benefit, birth and childcare allowances, national scholarships, and a quick comparison of major benefits — all calculated in your browser; nothing you type is sent anywhere.',
      heroChip1: 'EITC · 2025 income',
      heroChip2: 'Unemployment 2026',
      heroChip3: 'Birth & childcare 2026',
      heroChip4: 'Scholarships 2026',
      heroNotice: 'For reference only. Actual amounts and eligibility are decided by NTS Hometax, Work24, Bokjiro and the Korea Student Aid Foundation.',
      tabEarned: 'EITC & Child Credit',
      tabEarnedSub: '2025 income · 2026 filing',
      tabUnemployment: 'Unemployment',
      tabUnemploymentSub: 'Jobseeker benefit · 2026',
      tabFamily: 'Birth & Childcare',
      tabFamilySub: '2026',
      tabCompare: 'Benefit Compare',
      tabCompareSub: 'Official links',
      tabScholarship: 'National Scholarship',
      tabScholarshipSub: '2026 aid bands',
      formTitle: 'Your details',
      resultBadge: 'Estimate',
      copySummary: 'Copy summary',
      printSummary: 'Print',

      earnedTitle: 'Earned Income & Child Tax Credit estimator',
      earnedLead: 'Estimate the Earned Income Tax Credit (EITC) and Child Tax Credit for 2025 income (claimed in 2026) using the statutory three-stage formula — phase-in, flat and phase-out — with property and late-filing reductions applied in real time.',
      earnedHousehold: 'Household type',
      hhSingle: 'Single',
      hhOne: 'Single earner',
      hhDual: 'Dual earner',
      earnedHouseholdHint: 'Single: no spouse, dependent child or parent aged 70+ · Single earner: spouse (earning under ₩3M) or a dependent child/parent · Dual earner: both spouses earn ₩3M or more.',
      earnedIncomeLabel: 'Combined gross income (KRW)',
      earnedIncomeHint: 'Gross salary + business/religious income (business income after the industry adjustment rate). Income ceilings: single ₩22M / single earner ₩32M / dual earner ₩44M.',
      earnedChildrenLabel: 'Dependent children under 18',
      earnedChildrenHint: 'The Child Tax Credit is ₩500,000–₩1,000,000 per child.',
      earnedPropertyLabel: 'Household assets (as of 1 Jun 2025, no debt deduction)',
      propUnder: 'Under ₩170M · no reduction',
      propMid: '₩170M – under ₩240M · 50% reduction',
      propOver: '₩240M or more · not eligible',
      earnedApplyLabel: 'Filing type',
      applyRegular: 'Regular filing · 100%',
      applyLate: 'Late filing · 95%',
      earnedSingleParentNote: 'A parent raising dependent children without a spouse is classified as a single-earner household. Select “Single earner” to include the Child Tax Credit.',
      earnedResultTitle: 'Estimated EITC & Child Tax Credit',
      earnedTotalLabel: 'Estimated total',
      earnedEitc: 'Earned Income Tax Credit',
      earnedChild: 'Child Tax Credit',
      earnedDeduction: 'Reductions',
      earnedResultNote: 'Estimate based on Article 100-5 of the Restriction of Special Taxation Act and the Annex 11 table (which uses ₩100,000 income bands, so results may differ by tens of thousands of won). Actual payment is decided by the NTS Hometax review.',
      earnedFact1: 'Income ceilings (2025 combined income): single ₩22M · single earner ₩32M · dual earner ₩44M. Child Tax Credit: single- or dual-earner households under ₩70M.',
      earnedFact2: 'Assets of ₩170M–₩240M receive 50% of the calculated amount; ₩240M or more is excluded (debts are not deducted).',
      earnedFact3: 'Filing: 1 May–1 Jun 2026 regular (paid 27 Aug) · 2 Jun–1 Dec 2026 late filing (95% paid).',
      earnedFact4: 'Apply via NTS Hometax, the mobile notice or ARS (1544-9944). The minimum payment is ₩30,000.',

      earnedStatusOut: 'Above the income limit — not eligible',
      earnedStatusPropOver: 'Assets ₩240M or more — not eligible',
      earnedStatusChildOnly: 'Above EITC income limit · Child Tax Credit only',
      earnedStatusChildOver: 'EITC eligible · above Child Tax Credit income limit',
      earnedStatusOk: 'Within range · {tier} phase',
      tierInc: 'phase-in',
      tierFlat: 'flat',
      tierDec: 'phase-out',
      earnedNotEligible: 'Not eligible',
      earnedLimitText: 'Under {v}',
      earnedNoDed: 'None',
      earnedBreakdownTitle: 'Breakdown',
      erHousehold: 'Household type',
      erIncome: 'Combined gross income',
      erLimit: 'Income ceiling',
      erPhase: 'Phase',
      erEitc: 'Earned Income Tax Credit',
      erEitcRaw: 'EITC before reductions',
      erPropertyDed: 'Asset reduction (50%)',
      erPropertyLimit: 'Asset test (₩240M or more)',
      earnedExcluded: 'Excluded',
      erLateDed: 'Late filing reduction (5%)',
      erEitcFinal: 'EITC final',
      erChildGroup: 'Child Tax Credit',
      erChildRaw: 'Child Tax Credit before reductions',
      erChildDed: 'Child Tax Credit reduction (assets / late)',
      erChildFinal: 'Child Tax Credit final',
      erTotal: 'Estimated total',
      earnedNoChild: 'No dependent children',
      earnedChildFamilyOnly: 'Single- or dual-earner households only',
      earnedChildIncomeOver: 'Income ₩70M or more — not eligible',
      earnedChildSub: '{n} × {v} per child',
      earnedEitcSubRaw: 'Before reductions {v}',
      earnedMinRuleInc: 'Minimum payment rule applied (→ {v})',
      earnedMinRuleDec: 'Minimum payment rule applied (→ {v})',
      earnedPropDedPart: 'Assets 50% {v}',
      earnedLateDedPart: 'Late 5% {v}',

      unempTitle: 'Unemployment benefit (jobseeker) estimator',
      unempLead: 'For people who left a job on or after 1 January 2026. Enter your pay for the last three months, contractual daily hours, age and insured period to estimate the daily benefit (with floor and ceiling), benefit days and total payout.',
      unempModeLabel: 'How to enter pay',
      modeMonthly: 'Monthly salary',
      modeTotal: 'Total for 3 months',
      unempAmountLabelMonthly: 'Average monthly salary, last 3 months (gross, KRW)',
      unempAmountLabelTotal: 'Total wages, last 3 months (gross, KRW)',
      unempAmountHint: 'Gross pay including base salary, allowances and the relevant part of bonuses. A monthly figure is multiplied by 3 for the 3-month total.',
      unempDaysLabel: 'Calendar days in 3 months',
      unempDaysHint: 'Calendar days in the three months before leaving (usually 89–92). If unsure, leave 91.',
      unempHoursLabel: 'Contractual hours per day',
      hour8: '8 hours (full-time, 40h/week)',
      hour7: '7 hours',
      hour6: '6 hours',
      hour5: '5 hours',
      hour4: '4 hours',
      hour3: '3 hours',
      hour2: '2 hours',
      hour1: '1 hour',
      unempAgeLabel: 'Age on the last day · disability',
      ageUnder50: 'Under 50',
      ageOver50: '50 or older · disabled',
      unempPeriodLabel: 'Employment insurance period',
      periodLt1: 'Less than 1 year',
      period1to3: '1 year – under 3 years',
      period3to5: '3 years – under 5 years',
      period5to10: '5 years – under 10 years',
      periodGe10: '10 years or more',
      unempResultTitle: 'Estimated unemployment benefit',
      unempDailyLabel: 'Daily jobseeker benefit',
      unempMetricTotal: 'Estimated total payout',
      unempMetricDays: 'Benefit days',
      unempMetricMonth: '30-day monthly amount',
      unempMonthSub: 'Daily amount × 30',
      unempMetricAvg: 'Daily average wage',
      unempAvgSub: '3-month wages ÷ calendar days',
      unempResultNote: 'For separations on or after 1 Jan 2026 (ceiling ₩68,100/day = base wage cap ₩113,500 × 60%; floor ₩10,320 × 80% × contractual daily hours). If ordinary wage exceeds average wage the base changes; eligibility and benefit days are decided by Work24 and the local employment centre.',
      unempTableTitle: 'Benefit days table (Employment Insurance Act, Annex 1)',
      unempTableNote: 'The highlighted cell is the current selection. Benefit days depend on age at separation and the insured period.',
      unempFact1: 'Daily ceiling ₩68,100 (base wage cap ₩113,500 × 60%). If the base wage is higher, the ceiling applies.',
      unempFact2: 'Daily floor = 2026 minimum wage ₩10,320 × 80% × contractual daily hours — ₩66,048 for 8 hours.',
      unempFact3: 'Benefit days range from 120 to 270. The first 7 days after reporting are a waiting period; benefits must be claimed within 12 months of the day after separation.',
      unempFact4: 'Eligibility: 180+ insured days in the prior 18 months, involuntary separation and active job search. Apply via Work24 or the employment centre.',
      uBadgeUpper: 'Capped at maximum',
      uBadgeLower: 'Raised to minimum',
      uBadgeMid: '60% of average wage',
      uBreakdownTitle: 'Breakdown',
      urTotal3: 'Wages, last 3 months',
      urDays: 'Calendar days (3 months)',
      urAvg: 'Daily average wage',
      urRaw: 'Average wage × 60%',
      urLower: 'Minimum ({h}h basis)',
      urUpper: 'Maximum',
      urDaily: 'Daily jobseeker benefit applied',
      urCount: 'Benefit days',
      urMonth: '30-day monthly amount',
      urTotal: 'Estimated total payout',
      uDaysUnit: 'days',
      uDaysSub: '{age} · {period}',
      uTableHeadPeriod: 'Insured period',
      uTableHeadUnder: 'Under 50',
      uTableHeadOver: '50+ / disabled',

      familyTitle: 'Birth & childcare allowances (2026)',
      familyLead: 'Choose birth order, child age, care type and region to combine the first-meeting voucher, parental benefit, child allowance, home-care allowance and daycare voucher — showing this month\'s cash and the total support over the first two years (0–23 months).',
      familyOrderLabel: 'Birth order',
      orderFirst: 'First child',
      orderSecond: 'Second or later',
      familyAgeLabel: 'Child age',
      age0: 'Age 0 (0–11 months)',
      age1: 'Age 1 (12–23 months)',
      age2: '24 months – age 8 (child allowance)',
      familyCareLabel: 'Care type',
      careHome: 'At home',
      careDaycare: 'Daycare centre',
      familyRegionLabel: 'Region (child allowance regional top-up)',
      regionMetro: 'Capital area · ₩100,000/month',
      regionNonmet: 'Non-capital · ₩105,000/month',
      regionDepopPref: 'Depopulation area, preferred · ₩110,000/month',
      regionDepopSpec: 'Depopulation area, special · ₩120,000/month',
      familyVoucherLabel: 'Receive the child allowance as a local gift voucher (+₩10,000 bonus · depopulation areas only)',
      familyVoucherHint: 'The gift-voucher bonus applies only in preferred or special depopulation areas.',
      familyResultTitle: 'Estimated birth & childcare allowances',
      familyMonthlyCashLabel: 'Cash received this month',
      familyParentCash: 'Parental benefit (cash)',
      familyChildAllow: 'Child allowance',
      familyHomeAllow: 'Home-care allowance',
      familyDaycare: 'Daycare voucher',
      familyFirstMeet: 'First-meeting voucher (one-time at birth)',
      familyTwoYearLabel: 'Total support over the first 2 years (birth–24 months)',
      familyResultNote: 'The child allowance, parental benefit and first-meeting voucher are paid regardless of income. The 2-year total assumes today\'s care type and region apply throughout months 0–23 and excludes local top-ups or later rate changes.',
      familyFact1: 'First-meeting voucher: ₩2,000,000 for a first child, ₩3,000,000 for a second or later child — a card voucher usable for 2 years from birth.',
      familyFact2: 'Parental benefit: ₩1,000,000/month at age 0 and ₩500,000 at age 1. In daycare, age 0 pays ₩416,000 after the ₩584,000 fee; age 1 has no cash balance (₩515,000 daycare fee is a separate voucher).',
      familyFact3: 'Child allowance: under age 9 in 2026, ₩100,000 (capital) · ₩105,000 (non-capital) · ₩110,000–₩120,000 (depopulation areas) per month, plus ₩10,000 for gift-voucher payment.',
      familyFact4: 'Home-care allowance: ₩100,000/month for children aged 24–85 months not attending daycare or kindergarten. It does not overlap with the parental benefit.',
      fBreakdownTitle: 'Support breakdown',
      frParent: 'Parental benefit (cash)',
      frChild: 'Child allowance',
      frHome: 'Home-care allowance',
      frDaycare: 'Daycare voucher (monthly)',
      frMonthly: 'Monthly cash total',
      frMonthlyTotal: 'Monthly cash + daycare voucher',
      frFirstMeet: 'First-meeting voucher (one-time)',
      frTwoYearCash: '2-year cash total',
      frTwoYearVoucher: '2-year daycare voucher',
      frTwoYearTotal: '2-year total support',
      fParentSub0Home: 'Age 0 · ₩1,000,000/month',
      fParentSub0Day: 'Balance ₩416,000 (after ₩584,000 fee)',
      fParentSub1Home: 'Age 1 · ₩500,000/month',
      fParentSub1Day: 'No cash balance (₩515,000 fee separate)',
      fParentSub2: 'Not eligible (24 months or older)',
      fAllowSub: 'Under age 9 in 2026 · {v}/month{extra}',
      fVoucherIncluded: ' (incl. ₩10,000 voucher bonus)',
      fHomeSubOn: 'Home care, 24 months or older',
      fHomeSubOff: 'Not applicable',
      fDaycareSub0: 'Daycare fee, age 0',
      fDaycareSub1: 'Daycare fee, age 1',
      fDaycareSub2: 'Daycare 24+ months (fee not modelled)',
      fDaycareSubOff: 'Not in daycare',
      fFirstMeetPassed: '— (paid at birth)',
      fTwoYearSplit: 'Cash {cash} + voucher/daycare {voucher}',
      fStatus: '{age} · {care} · {region}',
      ageShort0: 'Age 0',
      ageShort1: 'Age 1',
      ageShort2: '24m–age 8',
      regionShortMetro: 'Capital area',
      regionShortNonmet: 'Non-capital',
      regionShortDepopPref: 'Depopulation (preferred)',
      regionShortDepopSpec: 'Depopulation (special)',

      compareTitle: 'Quick comparison of major benefits & official application sites',
      compareLead: 'The most-searched 2026 benefits in one table — who qualifies, how much, and where to apply. Filter by area and use the official links below to apply or check your status.',
      filterAll: 'All',
      filterWork: 'Work & income',
      filterFamily: 'Birth & childcare',
      filterSenior: 'Retirement',
      filterEdu: 'Students',
      colProgram: 'Benefit',
      colTarget: 'Who qualifies',
      colBenefit: '2026 support',
      colWhere: 'Where & when',
      compareNote: 'Amounts and rules verified 2026-12-19; actual payment depends on each agency\'s review. See the official sites for detailed conditions.',
      officialNo: 'OFFICIAL',
      officialTitle: 'Official application & lookup sites',
      officialLead: 'All links open the official site in a new window. Applying or looking up records requires identity verification.',
      official1Name: 'NTS Hometax',
      official1Desc: 'EITC and Child Tax Credit filing, income and asset records',
      official2Name: 'Work24',
      official2Desc: 'Unemployment benefit, National Employment Program, unemployment credit',
      official3Name: 'Bokjiro',
      official3Desc: 'Parental benefit, child allowance, first-meeting voucher, basic pension',
      official4Name: 'Korea Student Aid Foundation',
      official4Desc: 'National scholarship application, student aid band lookup',
      official5Name: 'Gov24',
      official5Desc: 'Custom benefit search (Subsidy24), online parental benefit application',
      official6Name: 'NPS (National Pension Service)',
      official6Desc: 'Basic pension application and check, unemployment credit',

      schTitle: 'National Scholarship estimator (2026)',
      schLead: 'Estimate your student aid band from monthly assessed household income, or pick a band directly to see the 2026 National Scholarship (Type I · multi-child) award and what you would pay yourself. Thresholds are based on the 2026 median income for a 4-person household, ₩6,494,738.',
      schModeLabel: 'How to set your aid band',
      schModeCalc: 'Estimate assessed income',
      schModeDirect: 'Choose aid band directly',
      schCalcTitle: 'Estimate your monthly assessed income',
      schIncomeLabel: 'Monthly assessed income (KRW)',
      schAssetsLabel: 'General assets & car (KRW)',
      schFinanceLabel: 'Financial assets (KRW)',
      schDebtLabel: 'Debt (KRW)',
      schBasicLabel: 'Basic livelihood or near-poverty recipient (full tuition if eligible)',
      schCalcHint: 'General assets and car are reduced by the ₩69,000,000 basic deduction and converted at 1.39%/month; financial assets at 2.09%/month. Debt is deducted from general assets first.',
      schBandLabel: 'Student aid band',
      schBandBasic: 'Basic / near-poverty (full tuition if eligible)',
      schBand1: 'Band 1 · up to ₩1,948,421 (30%)',
      schBand2: 'Band 2 · up to ₩3,247,369 (50%)',
      schBand3: 'Band 3 · up to ₩4,546,317 (70%)',
      schBand4: 'Band 4 · up to ₩5,845,264 (90%)',
      schBand5: 'Band 5 · up to ₩6,494,738 (100%)',
      schBand6: 'Band 6 · up to ₩8,443,159 (130%)',
      schBand7: 'Band 7 · up to ₩9,742,107 (150%)',
      schBand8: 'Band 8 · up to ₩12,989,476 (200%)',
      schBand9: 'Band 9 · up to ₩19,484,214 (300%)',
      schBand10: 'Band 10 · over ₩19,484,214 (not eligible)',
      schTypeLabel: 'Student type',
      schTypeGeneral: 'General (National Scholarship Type I)',
      schTypeMulti12: 'Multi-child: 1st or 2nd child',
      schTypeMulti3: 'Multi-child: 3rd child or later',
      schTuitionModeLabel: 'Tuition input basis',
      tuitionAnnual: 'Annual tuition',
      tuitionSemester: 'Per-semester tuition',
      schTuitionHint: 'Annual support is paid half per semester. A per-semester figure is multiplied by 2 for the annual amount.',
      schTuitionLabelAnnual: 'Annual tuition (KRW)',
      schTuitionLabelSemester: 'Tuition per semester (KRW)',
      schResultTitle: 'Estimated National Scholarship',
      schSupportLabel: 'Estimated scholarship (annual)',
      schMetricSemester: 'Estimated award per semester',
      schMetricSemesterSub: 'Annual award × 1/2',
      schMetricLimit: 'Annual award cap',
      schMetricSelfAnnual: 'Your cost (annual)',
      schSelfSub: 'Tuition − estimated award',
      schMetricSelfSemester: 'Your cost (semester)',
      schSelfSemSub: 'Tuition (semester) − semester award',
      schNote: 'For reference only. The actual aid band and scholarship award are decided by the Korea Student Aid Foundation (kosaf.go.kr) using household-size thresholds and its review. Also check the grade requirement (12 credits and 80 points in the previous semester, with exceptions such as first-semester freshmen).',
      schThresholdTitle: '2026 student aid band thresholds (4-person household)',
      schThresholdNote: 'Thresholds for monthly assessed income based on the 2026 median income for a 4-person household, ₩6,494,738. Your estimated band is highlighted.',
      schAmountTableTitle: '2026 National Scholarship amounts (within tuition)',
      sch2027Note: 'From semester 1 of 2027 the bands will be reorganised into five groups — bands 1–3 → A, 4–6 → B, 7–8 → C, 9 → D, 10 → E — with the same award amounts.',
      schFact1: 'Grade requirement: at least 12 credits and an 80-point average in the previous semester (exceptions such as the first semester for freshmen, transfer and returning students).',
      schFact2: 'Aid band thresholds vary by household size. This calculator uses the 2026 4-person household thresholds (median income ₩6,494,738).',
      schFact3: 'The scholarship is paid half per semester within tuition. Actual awards depend on the foundation\'s review, household consent and document submission.',
      schKosafLink: 'Check the official rules on the Korea Student Aid Foundation site (kosaf.go.kr)',
      bandBasic: 'Basic / near-poverty',
      band1: 'Band 1',
      band2: 'Band 2',
      band3: 'Band 3',
      band4: 'Band 4',
      band5: 'Band 5',
      band6: 'Band 6',
      band7: 'Band 7',
      band8: 'Band 8',
      band9: 'Band 9',
      band10: 'Band 10',
      schBandPctBasic: 'full tuition if eligible',
      schBandPct1: '≤30% of median',
      schBandPct2: '≤50% of median',
      schBandPct3: '≤70% of median',
      schBandPct4: '≤90% of median',
      schBandPct5: '≤100% of median',
      schBandPct6: '≤130% of median',
      schBandPct7: '≤150% of median',
      schBandPct8: '≤200% of median',
      schBandPct9: '≤300% of median',
      schBandPct10: '>300% · not eligible',
      schBadge: '{band} · {pct}',
      schBadgeBasic: 'Basic / near-poverty · full tuition if eligible',
      schBadge10: 'Band 10 · over 300% (not eligible)',
      schBreakdownTitle: 'Award breakdown',
      schAssessedTitle: 'Assessed-income estimate',
      srMode: 'Input method',
      srAssessed: 'Estimated monthly assessed income',
      srBand: 'Estimated aid band',
      srType: 'Student type',
      srTuition: 'Tuition (annual)',
      srLimit: 'Annual award cap',
      srFormula: 'Formula',
      srFormulaFull: 'Full tuition covered = {s}',
      srFormulaVal: 'min(tuition {t}, cap {l}) = {s}',
      srSupportAnnual: 'Estimated award (annual)',
      srSupportSem: 'Estimated award (semester)',
      srSelfAnnual: 'Your cost (annual)',
      srSelfSem: 'Your cost (semester)',
      srIncome: 'Monthly assessed income',
      srGeneral: 'General assets & car (monthly)',
      srGeneralFormula: '(general assets & car {net} − ₩69,000,000 basic deduction) × 1.39%',
      srGeneralZero: 'Within the ₩69M basic deduction → ₩0',
      srFinance: 'Financial assets (monthly)',
      srFinanceFormula: 'financial assets {net} × 2.09%',
      srDebtRow: 'Debt deducted',
      srAssessedTotal: 'Estimated monthly assessed income',
      srBasicApplied: 'Basic / near-poverty selected → full tuition',
      schFull: 'Full tuition',
      schNone: 'Not eligible',
      schLimitFull: 'Full tuition',
      schLimitSubPerSem: '{v} / semester',
      schTableBand: 'Band',
      schTableThreshold: 'Monthly assessed income threshold',
      schTablePct: 'Share of median',
      schBelow: 'or less',
      schOverText: 'Over ₩19,484,214',
      schBasicThreshold: 'Full tuition if eligible',
      schAmountThGroup: 'Aid band',
      schAmountThGeneral: 'General (Type I)',
      schAmountThMulti12: 'Multi-child 1st·2nd',
      schAmountThMulti3: 'Multi-child 3rd+',
      gBasic: 'Basic / near-poverty',
      g1to3: 'Bands 1–3',
      g4to6: 'Bands 4–6',
      g7to8: 'Bands 7–8',
      g9: 'Band 9',
      g10: 'Band 10',
      schAmountCell: '{a}/yr ({s}/sem)',

      faqNo: 'FAQ',
      faqTitle: 'Frequently asked questions',
      faq1Q: 'Can I claim a benefit based on this estimate alone?',
      faq1A: 'No. Every result is a reference estimate using rules verified 2026-12-19. Actual eligibility and amounts are decided by NTS Hometax, Work24, Bokjiro and the Korea Student Aid Foundation.',
      faq2Q: 'Do you receive more EITC the less you earn?',
      faq2A: 'No. There is a phase-in where the amount rises with income, a flat band at the maximum, and a phase-out where it falls. For example, a single household phases in under ₩4M, gets the ₩1.65M maximum from ₩4M to ₩9M, then phases out up to ₩22M.',
      faq3Q: 'Where is the income and asset information I enter sent?',
      faq3A: 'Everything is calculated inside your browser and nothing you enter is sent or stored anywhere. Only anonymous page views and button-click statistics are collected through Google Analytics (G-DNGVSZ3SN9).',
      faq4Q: 'Can I install it on my phone and use it offline?',
      faq4A: 'Yes. Choose “Add to Home screen” or “Install app” in your browser. The pages and calculator are cached on the device, so the calculator still works without an internet connection.',
      faq5Q: 'Does the student aid band depend on household size?',
      faq5A: 'Yes. This calculator uses thresholds for a 2026 4-person household (median income ₩6,494,738). The actual student aid band is set by the Korea Student Aid Foundation using household-size thresholds — check kosaf.go.kr.',

      gearNo: 'GEAR',
      gearTitle: 'Everyday items that help you organise paperwork and household budgets',
      gearSub: 'A document tray, a desk calculator, a stackable storage box, a label printer and a receipt/budget holder — affordable picks from AliExpress for keeping benefit paperwork and receipts in order.',
      gear1Cat: 'Document organizer',
      gear1Name: '5-tier paper & letter tray file organizer (with file holder)',
      gear1Desc: 'A 5-tier desktop file tray for stacking tax and benefit paperwork, bills and notices by category.',
      gear2Cat: 'Desk calculator',
      gear2Name: '12-digit solar & battery dual-power desk calculator',
      gear2Desc: 'A large LCD and 12-digit display for budgets, pay and insurance estimates.',
      gear3Cat: 'Storage box',
      gear3Name: '17-compartment clear stackable storage box (1 large + 16 small)',
      gear3Desc: 'Transparent compartments to sort receipts, vitamins, stationery and small items — and stack them.',
      gear4Cat: 'Label printer',
      gear4Name: 'Marklife P15 mini Bluetooth thermal label printer',
      gear4Desc: 'An inkless portable label printer to name folders, boxes and budget binders.',
      gear5Cat: 'Receipt & budget holder',
      gear5Name: 'Multi-layer receipt & invoice organizer folder with labels (accordion binder)',
      gear5Desc: 'A folder-style holder to file card receipts and invoices by month alongside your budget book.',
      gearCta: 'View on AliExpress ↗',
      disclosure: 'Disclosure: As an AliExpress Affiliate, we earn from qualifying purchases at no extra cost to you.',

      footerText1: 'KR Benefit & Allowance Lab — a free tool by Everyday Smart Living',
      footerShop: 'Digital downloads & templates',
      footerShopNote: 'Printable planners, 4K wallpapers and video loops made by the same studio.',
      browseStore: 'Browse the whole store',
      footerAlso: 'Also from Everyday Smart Living',
      footerNote: 'All calculations run in your browser and nothing you enter is sent anywhere. Shop links open Gumroad and product links open AliExpress; nothing you type is shared with them. Only anonymous page-view and interaction statistics are collected through Google Analytics (G-DNGVSZ3SN9). This site is not a government body and provides reference estimates only.',
      footerTagline: 'Never miss a benefit you are entitled to.',

      copiedMsg: 'Summary copied to the clipboard',
      copyFailedMsg: 'Could not copy. Please select and copy the text on screen.',
      summaryFooter: '※ Reference estimate based on rules verified 2026-12-19 — actual amounts and eligibility depend on the official agency review. KR Benefit & Allowance Lab https://come0100-jpg.github.io/kr-benefit-calculator/',
      printInputs: 'Your details',
      printResults: 'Results',
      printMeta: 'Estimate as of 2026-12-19 · KR Benefit & Allowance Lab',
      printDisclaimer: 'This document is a reference estimate based on rules verified 2026-12-19. Actual amounts and eligibility are decided by NTS Hometax, Work24, Bokjiro and the Korea Student Aid Foundation.'
    }
  };

  /* =====================================================================
   * 3. State & helpers
   * ===================================================================== */

  var state = {
    lang: 'ko',
    theme: 'light',
    tab: 'earned',
    filter: 'all',
    initialized: false,
    results: {}
  };
  var TAB_IDS = ['earned', 'unemployment', 'family', 'compare', 'scholarship'];
  var calcTimer = null;

  function $(id) { return document.getElementById(id); }
  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function t(key, vars) {
    var dict = I18N[state.lang] || I18N.ko;
    var s = dict[key];
    if (s === undefined) { s = I18N.ko[key]; }
    if (s === undefined) { return key; }
    if (vars) {
      s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] !== undefined ? String(vars[k]) : m; });
    }
    return s;
  }
  function numVal(id, fallback) {
    var el = $(id);
    if (!el) { return fallback || 0; }
    var v = parseFloat(String(el.value).replace(/,/g, ''));
    if (!isFinite(v) || v < 0) { return fallback !== undefined ? fallback : 0; }
    return v;
  }
  function intVal(id, fallback) {
    return Math.floor(numVal(id, fallback));
  }
  function radioVal(name, fallback) {
    var el = qs('input[name="' + name + '"]:checked');
    return el ? el.value : fallback;
  }
  function formatWon(n) {
    var r = Math.round(Number(n) || 0);
    if (state.lang === 'ko') { return r.toLocaleString('ko-KR') + '원'; }
    return '₩' + r.toLocaleString('en-US');
  }
  function shortWon(n) {
    var r = Math.round(Number(n) || 0);
    if (state.lang === 'ko' && r >= 10000 && r % 10000 === 0) {
      return (r / 10000).toLocaleString('ko-KR') + '만 원';
    }
    if (state.lang === 'ko' && r > 10000) {
      var man = Math.round(r / 1000) / 10;
      if (Math.abs(man * 10000 - r) < 1) { return man.toLocaleString('ko-KR') + '만 원'; }
    }
    return formatWon(r);
  }
  function pctText(x) { return (Math.round(x * 10) / 10).toLocaleString(state.lang === 'ko' ? 'ko-KR' : 'en-US') + '%'; }
  function daysText(n) { return state.lang === 'ko' ? (n + '일') : (n + ' days'); }
  function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }
  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params || {}); }
    } catch (e) { /* ignore */ }
  }
  function breakdownHTML(title, rows) {
    var html = '<p class="breakdown-title">' + title + '</p><table class="breakdown-table"><tbody>';
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.group) {
        html += '<tr class="breakdown-group"><th colspan="2">' + r.group + '</th></tr>';
      } else {
        html += '<tr' + (r.total ? ' class="breakdown-total"' : '') + '><th>' + r.label + '</th><td' + (r.negative ? ' class="is-negative"' : '') + '>' + r.value + '</td></tr>';
      }
    }
    html += '</tbody></table>';
    return html;
  }
  function row(label, value, opts) {
    var o = opts || {};
    return { label: label, value: value, negative: !!o.negative, total: !!o.total, group: o.group };
  }
  function plainRow(label, value) { return { label: label, value: value }; }

  /* =====================================================================
   * 4. Calculators
   * ===================================================================== */

  /* ---------- 4.1 Earned Income & Child Tax Credit ---------- */
  function calcEarned() {
    var hh = radioVal('earnedHousehold', 'one');
    var income = Math.max(0, Math.floor(numVal('earnedIncome')));
    var children = clamp(intVal('earnedChildren'), 0, 20);
    var prop = radioVal('earnedProperty', 'under');
    var apply = radioVal('earnedApply', 'regular');
    var cfg = EITC[hh];

    $('earnedSingleParentNote').hidden = !(hh === 'single' && children > 0);

    var propertyFactor = prop === 'mid' ? 0.5 : (prop === 'over' ? 0 : 1);
    var lateFactor = apply === 'late' ? 0.95 : 1;

    // ---- EITC ----
    var phase = 'none';
    var eitcRaw = 0;
    if (income < cfg.limit) {
      if (income < cfg.flatStart) {
        phase = 'inc';
        eitcRaw = income * cfg.max / cfg.flatStart;
      } else if (income < cfg.flatEnd) {
        phase = 'flat';
        eitcRaw = cfg.max;
      } else {
        phase = 'dec';
        eitcRaw = cfg.max - (income - cfg.flatEnd) * cfg.max / (cfg.limit - cfg.flatEnd);
      }
    }
    eitcRaw = Math.max(0, Math.floor(eitcRaw));

    var eitcAfterProp = Math.floor(eitcRaw * propertyFactor);
    var eitcAfterLate = Math.floor(eitcAfterProp * lateFactor);
    var eitcFinal = eitcAfterLate;
    var minRuleKey = '';
    if (eitcFinal < 15000) {
      eitcFinal = 0;
    } else if (phase === 'inc' && eitcFinal < 100000) {
      eitcFinal = 100000;
      minRuleKey = 'earnedMinRuleInc';
    } else if (phase === 'dec' && eitcFinal < 30000) {
      eitcFinal = 30000;
      minRuleKey = 'earnedMinRuleDec';
    }
    if (phase === 'none') { eitcFinal = 0; }

    // ---- Child Tax Credit ----
    var childScope = (hh === 'one' || hh === 'dual') && children > 0;
    var childPer = 0, childRaw = 0;
    var childFinal = 0;
    var cc = (hh === 'one' || hh === 'dual') ? CHILD_CREDIT[hh] : null;
    if (childScope && cc && income < cc.limit) {
      if (income <= cc.flatUntil) {
        childPer = cc.maxPer;
      } else {
        childPer = cc.maxPer - (income - cc.flatUntil) * (cc.maxPer - cc.minPer) / cc.span;
      }
      childPer = Math.max(cc.minPer, Math.floor(childPer));
      childRaw = childPer * children;
      childFinal = Math.floor(Math.floor(childRaw * propertyFactor) * lateFactor);
    }

    var total = eitcFinal + childFinal;
    var propertyDeduct = Math.floor(eitcRaw * (1 - propertyFactor) + childRaw * (1 - propertyFactor));
    var lateDeduct = Math.floor(eitcAfterProp * (1 - lateFactor) + Math.floor(childRaw * propertyFactor) * (1 - lateFactor));
    var totalDeduct = propertyDeduct + lateDeduct;

    // ---- Render ----
    $('earnedTotal').textContent = formatWon(total);

    var statusText;
    var eitcEligible = income < cfg.limit;
    if (prop === 'over') {
      statusText = t('earnedStatusPropOver');
    } else if (!eitcEligible && childFinal === 0) {
      statusText = t('earnedStatusOut');
    } else if (!eitcEligible && childFinal > 0) {
      statusText = t('earnedStatusChildOnly');
    } else if (childScope && income >= 70000000 && childFinal === 0) {
      statusText = t('earnedStatusChildOver');
    } else if (phase === 'none') {
      statusText = t('earnedStatusOut');
    } else {
      statusText = t('earnedStatusOk', { tier: t(phase === 'inc' ? 'tierInc' : (phase === 'flat' ? 'tierFlat' : 'tierDec')) });
    }
    $('earnedStatus').textContent = statusText;

    var ratio = clamp(income / cfg.limit, 0, 1);
    $('earnedGaugeFill').style.width = (ratio * 100).toFixed(1) + '%';
    $('earnedGaugeMarker').style.left = (ratio * 100).toFixed(1) + '%';
    $('earnedGaugeMax').textContent = t('earnedLimitText', { v: formatWon(cfg.limit) });

    $('earnedEitcValue').textContent = formatWon(eitcFinal);
    var eitcSub;
    if (phase === 'none' || prop === 'over') {
      eitcSub = t('earnedNotEligible');
    } else {
      eitcSub = t('earnedEitcSubRaw', { v: formatWon(eitcRaw) });
      if (minRuleKey) { eitcSub += ' · ' + t(minRuleKey, { v: formatWon(eitcFinal) }); }
    }
    $('earnedEitcSub').textContent = eitcSub;

    $('earnedChildValue').textContent = formatWon(childFinal);
    var childSub;
    if (children === 0) { childSub = t('earnedNoChild'); }
    else if (hh === 'single') { childSub = t('earnedChildFamilyOnly'); }
    else if (income >= 70000000) { childSub = t('earnedChildIncomeOver'); }
    else if (prop === 'over') { childSub = t('earnedStatusPropOver'); }
    else { childSub = t('earnedChildSub', { n: children, v: formatWon(childPer) }); }
    $('earnedChildSub').textContent = childSub;

    $('earnedDeductValue').textContent = formatWon(totalDeduct);
    var dedParts = [];
    if (prop === 'over') {
      dedParts.push(t('earnedStatusPropOver'));
    } else {
      if (prop === 'mid') { dedParts.push(t('earnedPropDedPart', { v: formatWon(propertyDeduct) })); }
      if (apply === 'late' && lateDeduct > 0) { dedParts.push(t('earnedLateDedPart', { v: formatWon(lateDeduct) })); }
    }
    $('earnedDeductSub').textContent = dedParts.length ? dedParts.join(' · ') : t('earnedNoDed');

    // ---- Breakdown rows ----
    var hhKey = hh === 'single' ? 'hhSingle' : (hh === 'one' ? 'hhOne' : 'hhDual');
    var propKey = prop === 'under' ? 'propUnder' : (prop === 'mid' ? 'propMid' : 'propOver');
    var applyKey = apply === 'late' ? 'applyLate' : 'applyRegular';
    var phaseKey = phase === 'inc' ? 'tierInc' : (phase === 'flat' ? 'tierFlat' : (phase === 'dec' ? 'tierDec' : 'earnedNotEligible'));
    var bRows = [];
    bRows.push(row(t('erHousehold'), t(hhKey)));
    bRows.push(row(t('erIncome'), formatWon(income)));
    bRows.push(row(t('erLimit'), t('earnedLimitText', { v: formatWon(cfg.limit) })));
    bRows.push(row(t('erPhase'), t(phaseKey)));
    bRows.push(row(t('erEitcRaw'), formatWon(eitcRaw)));
    if (prop === 'mid') { bRows.push(row(t('erPropertyDed'), '−' + formatWon(propertyDeduct), { negative: true })); }
    if (prop === 'over') { bRows.push(row(t('erPropertyLimit'), t('earnedExcluded'))); }
    if (apply === 'late' && lateDeduct > 0) { bRows.push(row(t('erLateDed'), '−' + formatWon(lateDeduct), { negative: true })); }
    if (minRuleKey) { bRows.push(row(t('erPhase'), t(minRuleKey, { v: formatWon(eitcFinal) }))); }
    bRows.push(row(t('erEitcFinal'), formatWon(eitcFinal)));
    bRows.push({ group: t('erChildGroup') });
    bRows.push(row(t('erChildRaw'), formatWon(childRaw)));
    var childDed = Math.max(0, childRaw - childFinal);
    bRows.push(row(t('erChildDed'), childDed > 0 ? '−' + formatWon(childDed) : formatWon(0), { negative: childDed > 0 }));
    bRows.push(row(t('erChildFinal'), formatWon(childFinal)));
    bRows.push(row(t('erTotal'), formatWon(total), { total: true }));
    $('earnedDetail').innerHTML = breakdownHTML(t('earnedBreakdownTitle'), bRows);

    state.results.earned = {
      amount: total,
      titleKey: 'earnedResultTitle',
      inputs: [
        plainRow(t('erHousehold'), t(hhKey)),
        plainRow(t('erIncome'), formatWon(income)),
        plainRow(t('earnedChildrenLabel'), String(children) + (state.lang === 'ko' ? '명' : '')),
        plainRow(t('earnedPropertyLabel'), t(propKey)),
        plainRow(t('earnedApplyLabel'), t(applyKey))
      ],
      rows: [
        plainRow(t('erEitcFinal'), formatWon(eitcFinal)),
        plainRow(t('erChildFinal'), formatWon(childFinal)),
        plainRow(t('erTotal'), formatWon(total))
      ]
    };
  }

  /* ---------- 4.2 Unemployment benefit ---------- */
  function calcUnemployment() {
    var mode = radioVal('unempMode', 'monthly');
    var inputAmt = Math.floor(numVal('unempSalary'));
    var total3 = mode === 'monthly' ? inputAmt * 3 : inputAmt;
    var daysRaw = Math.floor(numVal('unempDays', 91));
    var days = (daysRaw >= 1 && daysRaw <= 366) ? daysRaw : 91;
    var hours = clamp(Math.round(numVal('unempHours', 8) || 8), 1, 8);
    var age = radioVal('unempAge', 'under');
    var period = $('unempPeriod').value || '1to3';
    var pObj = UNEMP.periods[0];
    for (var i = 0; i < UNEMP.periods.length; i++) { if (UNEMP.periods[i].id === period) { pObj = UNEMP.periods[i]; } }

    var avg = total3 / days;
    var raw = avg * 0.6;
    var lower = UNEMP.minWage2026 * UNEMP.minRate * hours;
    var upper = UNEMP.upperDaily;
    var daily = Math.floor(clamp(raw, lower, upper));
    var badgeKey = raw >= upper ? 'uBadgeUpper' : (raw <= lower ? 'uBadgeLower' : 'uBadgeMid');
    var benefitDays = pObj.days[age === 'over' ? 1 : 0];
    var month = daily * 30;
    var total = daily * benefitDays;

    $('unempAmountLabel').textContent = t(mode === 'monthly' ? 'unempAmountLabelMonthly' : 'unempAmountLabelTotal');

    $('unempDaily').textContent = formatWon(daily);
    $('unempBadge').textContent = t(badgeKey);

    var gRatio = clamp((raw - lower) / (upper - lower), 0, 1);
    $('unempGaugeFill').style.width = (gRatio * 100).toFixed(1) + '%';
    $('unempGaugeMarker').style.left = (gRatio * 100).toFixed(1) + '%';
    $('unempGaugeMin').textContent = formatWon(lower);
    $('unempGaugeMax').textContent = formatWon(upper);

    $('unempTotal').textContent = formatWon(total);
    $('unempTotalSub').textContent = formatWon(daily) + ' × ' + daysText(benefitDays);
    $('unempDaysOut').textContent = daysText(benefitDays);
    $('unempDaysSub').textContent = t('uDaysSub', { age: t(age === 'over' ? 'ageOver50' : 'ageUnder50'), period: t(pObj.key) });
    $('unempMonth').textContent = formatWon(month);
    $('unempAvg').textContent = formatWon(avg);

    var bRows = [
      row(t('urTotal3'), formatWon(total3)),
      row(t('urDays'), daysText(days)),
      row(t('urAvg'), formatWon(avg)),
      row(t('urRaw'), formatWon(Math.floor(raw))),
      row(t('urLower', { h: hours }), formatWon(lower)),
      row(t('urUpper'), formatWon(upper)),
      row(t('urDaily'), formatWon(daily)),
      row(t('urCount'), daysText(benefitDays)),
      row(t('urMonth'), formatWon(month)),
      row(t('urTotal'), formatWon(total), { total: true })
    ];
    $('unempDetail').innerHTML = breakdownHTML(t('uBreakdownTitle'), bRows);

    // days table
    var th = '<thead><tr><th scope="col">' + t('uTableHeadPeriod') + '</th><th scope="col" class="num">' + t('uTableHeadUnder') + '</th><th scope="col" class="num">' + t('uTableHeadOver') + '</th></tr></thead><tbody>';
    for (var j = 0; j < UNEMP.periods.length; j++) {
      var p = UNEMP.periods[j];
      var curRow = p.id === period;
      th += '<tr' + (curRow ? ' class="is-current"' : '') + '><td>' + t(p.key) + '</td><td class="num' + (curRow && age === 'under' ? ' is-current' : '') + '">' + daysText(p.days[0]) + '</td><td class="num' + (curRow && age === 'over' ? ' is-current' : '') + '">' + daysText(p.days[1]) + '</td></tr>';
    }
    th += '</tbody>';
    $('unempDaysTable').innerHTML = th;

    state.results.unemployment = {
      amount: daily,
      titleKey: 'unempResultTitle',
      inputs: [
        plainRow(t('unempModeLabel'), t(mode === 'monthly' ? 'modeMonthly' : 'modeTotal')),
        plainRow(t(mode === 'monthly' ? 'unempAmountLabelMonthly' : 'unempAmountLabelTotal'), formatWon(inputAmt)),
        plainRow(t('unempDaysLabel'), daysText(days)),
        plainRow(t('unempHoursLabel'), hours + (state.lang === 'ko' ? '시간' : 'h')),
        plainRow(t('unempAgeLabel'), t(age === 'over' ? 'ageOver50' : 'ageUnder50')),
        plainRow(t('unempPeriodLabel'), t(pObj.key))
      ],
      rows: [
        plainRow(t('urDaily'), formatWon(daily) + ' (' + t(badgeKey) + ')'),
        plainRow(t('unempMetricDays'), daysText(benefitDays)),
        plainRow(t('urMonth'), formatWon(month)),
        plainRow(t('urTotal'), formatWon(total))
      ]
    };
  }

  /* ---------- 4.3 Birth & childcare allowances ---------- */
  function calcFamily() {
    var order = radioVal('familyOrder', 'first');
    var age = radioVal('familyAge', 'age0');
    var care = radioVal('familyCare', 'home');
    var region = $('familyRegion').value || 'metro';
    var voucherAllowed = (region === 'depopPref' || region === 'depopSpec');
    var voucherEl = $('familyVoucher');
    voucherEl.disabled = !voucherAllowed;
    if (!voucherAllowed) { voucherEl.checked = false; }
    var voucher = voucherAllowed && voucherEl.checked;

    var allowBase = FAMILY.childAllowBase[region];
    var allow = allowBase + (voucher ? FAMILY.voucherBonus : 0);
    var firstMeet = order === 'first' ? FAMILY.firstMeet.first : FAMILY.firstMeet.second;

    var parentCash = 0, daycareFee = 0;
    if (age === 'age0') {
      if (care === 'home') { parentCash = FAMILY.parentBenefit.age0; }
      else { parentCash = FAMILY.parentCashDaycare.age0; daycareFee = FAMILY.daycareFee.age0; }
    } else if (age === 'age1') {
      if (care === 'home') { parentCash = FAMILY.parentBenefit.age1; }
      else { parentCash = FAMILY.parentCashDaycare.age1; daycareFee = FAMILY.daycareFee.age1; }
    }
    var homeAllow = (age === 'age2' && care === 'home') ? FAMILY.homeAllow : 0;
    var monthlyCash = parentCash + allow + homeAllow;
    var firstMeetNow = (age === 'age0' || age === 'age1') ? firstMeet : 0;

    // first 2 years (0-23 months) projection
    var p0cash, p0fee, p1cash, p1fee;
    if (care === 'home') {
      p0cash = FAMILY.parentBenefit.age0; p0fee = 0;
      p1cash = FAMILY.parentBenefit.age1; p1fee = 0;
    } else {
      p0cash = FAMILY.parentCashDaycare.age0; p0fee = FAMILY.daycareFee.age0;
      p1cash = FAMILY.parentCashDaycare.age1; p1fee = FAMILY.daycareFee.age1;
    }
    var twoYearCash = firstMeet + (p0cash + p1cash) * 12 + allow * 24;
    var twoYearVoucher = (p0fee + p1fee) * 12;
    var twoYearTotal = twoYearCash + twoYearVoucher;

    $('familyMonthlyCash').textContent = formatWon(monthlyCash);
    var ageShort = t(age === 'age0' ? 'ageShort0' : (age === 'age1' ? 'ageShort1' : 'ageShort2'));
    var regionShort = t(region === 'metro' ? 'regionShortMetro' : (region === 'nonmet' ? 'regionShortNonmet' : (region === 'depopPref' ? 'regionShortDepopPref' : 'regionShortDepopSpec')));
    $('familyStatus').textContent = t('fStatus', { age: ageShort, care: t(care === 'home' ? 'careHome' : 'careDaycare'), region: regionShort });

    $('familyParentCash').textContent = formatWon(parentCash);
    var parentSub;
    if (age === 'age0') { parentSub = t(care === 'home' ? 'fParentSub0Home' : 'fParentSub0Day'); }
    else if (age === 'age1') { parentSub = t(care === 'home' ? 'fParentSub1Home' : 'fParentSub1Day'); }
    else { parentSub = t('fParentSub2'); }
    $('familyParentCashSub').textContent = parentSub;

    $('familyChildAllow').textContent = formatWon(allow);
    $('familyChildAllowSub').textContent = t('fAllowSub', { v: formatWon(allow), extra: voucher ? t('fVoucherIncluded') : '' });

    $('familyHomeAllow').textContent = formatWon(homeAllow);
    $('familyHomeAllowSub').textContent = t(homeAllow > 0 ? 'fHomeSubOn' : 'fHomeSubOff');

    $('familyDaycare').textContent = formatWon(daycareFee);
    var dcSub;
    if (care !== 'daycare') { dcSub = t('fDaycareSubOff'); }
    else if (age === 'age0') { dcSub = t('fDaycareSub0'); }
    else if (age === 'age1') { dcSub = t('fDaycareSub1'); }
    else { dcSub = t('fDaycareSub2'); }
    $('familyDaycareSub').textContent = dcSub;

    $('familyFirstMeet').textContent = (age === 'age2') ? t('fFirstMeetPassed') : formatWon(firstMeetNow);
    $('familyTwoYearTotal').textContent = formatWon(twoYearTotal);
    $('familyTwoYearSplit').textContent = t('fTwoYearSplit', { cash: formatWon(twoYearCash), voucher: formatWon(twoYearVoucher) });

    var bRows = [
      row(t('frParent'), formatWon(parentCash)),
      row(t('frChild'), formatWon(allow)),
      row(t('frHome'), formatWon(homeAllow)),
      row(t('frMonthly'), formatWon(monthlyCash)),
      row(t('frDaycare'), formatWon(daycareFee)),
      row(t('frMonthlyTotal'), formatWon(monthlyCash + daycareFee)),
      row(t('frFirstMeet'), formatWon(firstMeetNow)),
      row(t('frTwoYearCash'), formatWon(twoYearCash)),
      row(t('frTwoYearVoucher'), formatWon(twoYearVoucher)),
      row(t('frTwoYearTotal'), formatWon(twoYearTotal), { total: true })
    ];
    $('familyDetail').innerHTML = breakdownHTML(t('fBreakdownTitle'), bRows);

    state.results.family = {
      amount: monthlyCash,
      titleKey: 'familyResultTitle',
      inputs: [
        plainRow(t('familyOrderLabel'), t(order === 'first' ? 'orderFirst' : 'orderSecond')),
        plainRow(t('familyAgeLabel'), ageShort),
        plainRow(t('familyCareLabel'), t(care === 'home' ? 'careHome' : 'careDaycare')),
        plainRow(t('familyRegionLabel'), regionShort + (voucher ? ' + ' + (state.lang === 'ko' ? '지역사랑상품권' : 'local gift voucher') : ''))
      ],
      rows: [
        plainRow(t('familyMonthlyCashLabel'), formatWon(monthlyCash)),
        plainRow(t('frDaycare'), formatWon(daycareFee)),
        plainRow(t('frFirstMeet'), formatWon(firstMeetNow)),
        plainRow(t('familyTwoYearLabel'), formatWon(twoYearTotal) + ' (' + t('fTwoYearSplit', { cash: formatWon(twoYearCash), voucher: formatWon(twoYearVoucher) }) + ')')
      ]
    };
  }

  /* ---------- 4.4 National Scholarship ---------- */
  function bandFromIncome(amount) {
    // b1..b9 thresholds ascending
    if (amount <= 1948421) { return 'b1'; }
    if (amount <= 3247369) { return 'b2'; }
    if (amount <= 4546317) { return 'b3'; }
    if (amount <= 5845264) { return 'b4'; }
    if (amount <= 6494738) { return 'b5'; }
    if (amount <= 8443159) { return 'b6'; }
    if (amount <= 9742107) { return 'b7'; }
    if (amount <= 12989476) { return 'b8'; }
    if (amount <= 19484214) { return 'b9'; }
    return 'b10';
  }
  function bandLabel(band) {
    if (band === 'basic') { return t('bandBasic'); }
    return t('band' + band.replace('b', ''));
  }
  function bandPctLabel(band) {
    if (band === 'basic') { return t('schBandPctBasic'); }
    return t('schBandPct' + band.replace('b', ''));
  }
  function bandBadgeText(band) {
    if (band === 'basic') { return t('schBadgeBasic'); }
    if (band === 'b10') { return t('schBadge10'); }
    return t('schBadge', { band: bandLabel(band), pct: bandPctLabel(band) });
  }
  function typeLabel(type) {
    return t(type === 'general' ? 'schTypeGeneral' : (type === 'multi12' ? 'schTypeMulti12' : 'schTypeMulti3'));
  }
  function schLimitCell(limit) {
    if (limit === Infinity) { return t('schFull'); }
    if (limit === 0) { return t('schNone'); }
    return t('schAmountCell', { a: shortWon(limit), s: shortWon(limit / 2) });
  }

  function renderSchBandTable(currentBand) {
    var html = '<thead><tr><th scope="col">' + t('schTableBand') + '</th><th scope="col">' + t('schTableThreshold') + '</th><th scope="col" class="num">' + t('schTablePct') + '</th></tr></thead><tbody>';
    for (var i = 0; i < SCH_BANDS.length; i++) {
      var b = SCH_BANDS[i];
      var label = bandLabel(b.id);
      var threshold;
      var pct;
      if (b.id === 'basic') {
        threshold = t('schBasicThreshold');
        pct = '—';
      } else if (b.over) {
        threshold = t('schOverText');
        pct = '300%+';
      } else {
        threshold = formatWon(b.max) + ' ' + t('schBelow');
        pct = b.pct + '%';
      }
      html += '<tr' + (b.id === currentBand ? ' class="is-current"' : '') + '><td>' + label + '</td><td>' + threshold + '</td><td class="num">' + pct + '</td></tr>';
    }
    html += '</tbody>';
    $('schBandTable').innerHTML = html;
  }

  function renderSchAmountTable(currentBand, currentType) {
    var html = '<thead><tr><th scope="col">' + t('schAmountThGroup') + '</th><th scope="col" class="num">' + t('schAmountThGeneral') + '</th><th scope="col" class="num">' + t('schAmountThMulti12') + '</th><th scope="col" class="num">' + t('schAmountThMulti3') + '</th></tr></thead><tbody>';
    for (var i = 0; i < SCH_GROUPS.length; i++) {
      var g = SCH_GROUPS[i];
      var isCurGroup = g.bands.indexOf(currentBand) !== -1;
      html += '<tr><th scope="row"' + (isCurGroup ? ' class="is-current"' : '') + '>' + t(g.id) + '</th>';
      for (var j = 0; j < SCH_TYPES.length; j++) {
        var ty = SCH_TYPES[j];
        var lim = SCH_LIMITS[ty][g.bands[0]];
        var cur = isCurGroup && ty === currentType;
        html += '<td class="num' + (cur ? ' is-current' : '') + '">' + schLimitCell(lim) + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody>';
    $('schAmountTable').innerHTML = html;
  }

  function calcScholarship() {
    var mode = radioVal('schMode', 'calc');
    $('schCalcFields').hidden = mode !== 'calc';
    $('schDirectFields').hidden = mode !== 'direct';

    var band = 'b3';
    var assessed = null;
    var parts = null;
    if (mode === 'calc') {
      var income = Math.max(0, numVal('schIncome'));
      var assets = Math.max(0, numVal('schAssets'));
      var finance = Math.max(0, numVal('schFinance'));
      var debt = Math.max(0, numVal('schDebt'));
      var basicChecked = $('schBasic').checked;

      var debtToGeneral = Math.min(debt, assets);
      var generalNet = assets - debtToGeneral;
      var debtLeft = debt - debtToGeneral;
      var financeNet = Math.max(0, finance - debtLeft);
      var generalBase = Math.max(0, generalNet - SCH_BASIC_DEDUCTION);
      var generalMonthly = generalBase * SCH_GENERAL_RATE;
      var financeMonthly = financeNet * SCH_FINANCE_RATE;
      assessed = income + generalMonthly + financeMonthly;
      parts = {
        income: income, assets: assets, finance: finance, debt: debt,
        generalNet: generalNet, generalBase: generalBase, generalMonthly: generalMonthly,
        financeNet: financeNet, financeMonthly: financeMonthly, basic: basicChecked
      };
      band = basicChecked ? 'basic' : bandFromIncome(assessed);
    } else {
      band = $('schBand').value || 'b3';
    }

    var type = radioVal('schType', 'general');
    var tmode = radioVal('schTuitionMode', 'annual');
    var tuitionInput = Math.max(0, numVal('schTuition'));
    var annual = tmode === 'annual' ? tuitionInput : tuitionInput * 2;
    var sem = annual / 2;

    var limit = SCH_LIMITS[type][band];
    var supportAnnual = (limit === Infinity) ? annual : Math.min(annual, limit);
    var supportSem = supportAnnual / 2;
    var selfAnnual = annual - supportAnnual;
    var selfSem = selfAnnual / 2;

    $('schTuitionLabel').textContent = t(tmode === 'annual' ? 'schTuitionLabelAnnual' : 'schTuitionLabelSemester');

    $('schSupportAnnual').textContent = formatWon(supportAnnual);
    $('schBandBadge').textContent = bandBadgeText(band);
    $('schSupportSem').textContent = formatWon(supportSem);
    $('schLimit').textContent = (limit === Infinity) ? t('schLimitFull') : formatWon(limit);
    $('schLimitSub').textContent = (limit === Infinity) ? t('schLimitFull') : (limit === 0 ? t('schNone') : t('schLimitSubPerSem', { v: formatWon(limit / 2) }));
    $('schSelfAnnual').textContent = formatWon(selfAnnual);
    $('schSelfSem').textContent = formatWon(selfSem);

    // main breakdown
    var bRows = [];
    bRows.push(row(t('srMode'), t(mode === 'calc' ? 'schModeCalc' : 'schModeDirect')));
    if (mode === 'calc') {
      bRows.push(row(t('srAssessed'), formatWon(assessed)));
    }
    bRows.push(row(t('srBand'), bandBadgeText(band)));
    bRows.push(row(t('srType'), typeLabel(type)));
    bRows.push(row(t('srTuition'), formatWon(annual)));
    bRows.push(row(t('srLimit'), (limit === Infinity) ? t('schLimitFull') : formatWon(limit)));
    bRows.push(row(t('srFormula'), (limit === Infinity)
      ? t('srFormulaFull', { s: formatWon(supportAnnual) })
      : t('srFormulaVal', { t: formatWon(annual), l: formatWon(limit), s: formatWon(supportAnnual) })));
    bRows.push(row(t('srSupportAnnual'), formatWon(supportAnnual), { total: true }));
    bRows.push(row(t('srSupportSem'), formatWon(supportSem)));
    bRows.push(row(t('srSelfAnnual'), formatWon(selfAnnual)));
    bRows.push(row(t('srSelfSem'), formatWon(selfSem)));
    $('schDetail').innerHTML = breakdownHTML(t('schBreakdownTitle'), bRows);

    // assessed income breakdown
    if (mode === 'calc') {
      var aRows = [];
      aRows.push(row(t('srIncome'), formatWon(parts.income)));
      if (parts.generalBase > 0) {
        aRows.push(row(t('srGeneral') + ' · ' + t('srGeneralFormula', { net: formatWon(parts.generalNet) }), formatWon(parts.generalMonthly)));
      } else {
        aRows.push(row(t('srGeneral') + ' · ' + t('srGeneralZero'), formatWon(0)));
      }
      aRows.push(row(t('srFinance') + ' · ' + t('srFinanceFormula', { net: formatWon(parts.financeNet) }), formatWon(parts.financeMonthly)));
      if (parts.debt > 0) {
        aRows.push(row(t('srDebtRow'), '−' + formatWon(parts.debt), { negative: true }));
      }
      if (parts.basic) {
        aRows.push(row(t('srBand'), t('srBasicApplied')));
      }
      aRows.push(row(t('srAssessedTotal'), formatWon(assessed), { total: true }));
      $('schAssessedDetail').innerHTML = breakdownHTML(t('schAssessedTitle'), aRows);
    } else {
      $('schAssessedDetail').innerHTML = '';
    }

    renderSchBandTable(band);
    renderSchAmountTable(band, type);

    var inputs = [
      plainRow(t('srMode'), t(mode === 'calc' ? 'schModeCalc' : 'schModeDirect'))
    ];
    if (mode === 'calc') {
      inputs.push(plainRow(t('schIncomeLabel'), formatWon(parts.income)));
      inputs.push(plainRow(t('schAssetsLabel'), formatWon(parts.assets)));
      inputs.push(plainRow(t('schFinanceLabel'), formatWon(parts.finance)));
      inputs.push(plainRow(t('schDebtLabel'), formatWon(parts.debt)));
    } else {
      inputs.push(plainRow(t('schBandLabel'), bandBadgeText(band)));
    }
    inputs.push(plainRow(t('schTypeLabel'), typeLabel(type)));
    inputs.push(plainRow(t(tmode === 'annual' ? 'tuitionAnnual' : 'tuitionSemester'), formatWon(tuitionInput)));

    state.results.scholarship = {
      amount: supportAnnual,
      titleKey: 'schResultTitle',
      inputs: inputs,
      rows: [
        plainRow(t('srAssessed'), mode === 'calc' ? formatWon(assessed) : '—'),
        plainRow(t('srBand'), bandBadgeText(band)),
        plainRow(t('srLimit'), (limit === Infinity) ? t('schLimitFull') : formatWon(limit)),
        plainRow(t('srSupportAnnual'), formatWon(supportAnnual)),
        plainRow(t('srSupportSem'), formatWon(supportSem)),
        plainRow(t('srSelfAnnual'), formatWon(selfAnnual)),
        plainRow(t('srSelfSem'), formatWon(selfSem))
      ]
    };
  }

  /* =====================================================================
   * 5. Compare table
   * ===================================================================== */
  function renderCompare() {
    var body = $('compareBody');
    if (!body) { return; }
    var html = '';
    for (var i = 0; i < COMPARE_ROWS.length; i++) {
      var r = COMPARE_ROWS[i];
      if (state.filter !== 'all' && r.cat !== state.filter) { continue; }
      html += '<tr data-cat="' + r.cat + '"><td>' + r.name[state.lang] + '</td><td>' + r.target[state.lang] + '</td><td>' + r.benefit[state.lang] + '</td><td>' + r.where[state.lang] + '</td></tr>';
    }
    body.innerHTML = html;
  }

  /* =====================================================================
   * 6. Recalc / summary / print / copy
   * ===================================================================== */
  function recalcAll() {
    try { calcEarned(); } catch (e) { if (window.console) { console.error('earned', e); } }
    try { calcUnemployment(); } catch (e) { if (window.console) { console.error('unemployment', e); } }
    try { calcFamily(); } catch (e) { if (window.console) { console.error('family', e); } }
    try { calcScholarship(); } catch (e) { if (window.console) { console.error('scholarship', e); } }
    try { renderCompare(); } catch (e) { if (window.console) { console.error('compare', e); } }
  }

  function scheduleCalcEvent() {
    clearTimeout(calcTimer);
    calcTimer = setTimeout(function () {
      if (!state.initialized) { return; }
      var r = state.results[state.tab];
      if (!r) { return; }
      track('benefit_calculate', { tab: state.tab, amount: Math.round(r.amount || 0) });
    }, 700);
  }

  function summaryText(tab) {
    var r = state.results[tab];
    if (!r) { return ''; }
    var lines = ['[' + t(r.titleKey) + ']'];
    for (var i = 0; i < r.inputs.length; i++) { lines.push(r.inputs[i].label + ': ' + r.inputs[i].value); }
    lines.push('');
    for (var j = 0; j < r.rows.length; j++) { lines.push(r.rows[j].label + ': ' + r.rows[j].value); }
    lines.push('');
    lines.push(t('summaryFooter'));
    return lines.join('\n');
  }

  function printHTML(tab) {
    var r = state.results[tab];
    if (!r) { return ''; }
    var html = '<div class="print-sheet"><h1>' + t(r.titleKey) + '</h1><p class="print-meta">' + t('printMeta') + '</p>';
    html += '<h2>' + t('printInputs') + '</h2><table><tbody>';
    for (var i = 0; i < r.inputs.length; i++) { html += '<tr><th>' + r.inputs[i].label + '</th><td>' + r.inputs[i].value + '</td></tr>'; }
    html += '</tbody></table><h2>' + t('printResults') + '</h2><table><tbody>';
    for (var j = 0; j < r.rows.length; j++) { html += '<tr><th>' + r.rows[j].label + '</th><td>' + r.rows[j].value + '</td></tr>'; }
    html += '</tbody></table><p class="print-fine">' + t('printDisclaimer') + '</p></div>';
    return html;
  }

  var toastTimer = null;
  function showToast(msg) {
    var el = qs('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  function copySummary(tab) {
    var text = summaryText(tab);
    if (!text) { return; }
    track('copy_summary', { tab: tab });
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(ok ? t('copiedMsg') : t('copyFailedMsg'));
      } catch (e) { showToast(t('copyFailedMsg')); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { showToast(t('copiedMsg')); }, fallback);
    } else {
      fallback();
    }
  }

  function printTab(tab) {
    $('print-summary').innerHTML = printHTML(tab);
    track('print_summary', { tab: tab });
    window.print();
  }

  /* =====================================================================
   * 7. Language, theme, tabs
   * ===================================================================== */
  function updateThemeLabel() {
    var label = $('theme-label');
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (label) { label.textContent = isDark ? t('themeLight') : t('themeDark'); }
    var btn = $('theme-toggle');
    if (btn) { btn.setAttribute('aria-label', isDark ? (state.lang === 'ko' ? '라이트 테마로 전환' : 'Switch to light theme') : (state.lang === 'ko' ? '다크 테마로 전환' : 'Switch to dark theme')); }
  }

  function applyLang(lang) {
    state.lang = (lang === 'en') ? 'en' : 'ko';
    document.documentElement.lang = state.lang;
    var els = qsa('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var key = els[i].getAttribute('data-i18n');
      var val = I18N[state.lang][key];
      if (val === undefined) { val = I18N.ko[key]; }
      if (val !== undefined) { els[i].textContent = val; }
    }
    document.title = META_TEXT[state.lang].title;
    var md = qs('meta[name="description"]');
    if (md) { md.setAttribute('content', META_TEXT[state.lang].desc); }
    var ogt = qs('meta[property="og:title"]');
    if (ogt) { ogt.setAttribute('content', META_TEXT[state.lang].title); }
    var ogd = qs('meta[property="og:description"]');
    if (ogd) { ogd.setAttribute('content', META_TEXT[state.lang].desc); }
    var langBtn = $('lang-toggle');
    var langLabel = $('lang-label');
    if (langLabel) { langLabel.textContent = state.lang === 'ko' ? 'EN' : '한국어'; }
    if (langBtn) {
      langBtn.setAttribute('aria-label', state.lang === 'ko' ? 'Switch to English' : '한국어로 전환');
      langBtn.setAttribute('title', state.lang === 'ko' ? 'English' : '한국어');
    }
    updateThemeLabel();
    recalcAll();
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    if (state.theme === 'dark') { document.documentElement.setAttribute('data-theme', 'dark'); }
    else { document.documentElement.removeAttribute('data-theme'); }
    updateThemeLabel();
  }

  function tabFromLocation() {
    var h = (location.hash || '').replace(/^#/,'').toLowerCase();
    if (TAB_IDS.indexOf(h) !== -1) { return h; }
    try {
      var p = new URLSearchParams(location.search).get('tab');
      if (p && TAB_IDS.indexOf(p.toLowerCase()) !== -1) { return p.toLowerCase(); }
    } catch (e) { /* ignore */ }
    return null;
  }

  function activateTab(tab, opts) {
    if (TAB_IDS.indexOf(tab) === -1) { tab = 'earned'; }
    state.tab = tab;
    var btns = qsa('.tab-btn');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-tab') === tab;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
      btns[i].tabIndex = on ? 0 : -1;
      if (on) { btns[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    }
    var panels = qsa('.tab-panel');
    for (var j = 0; j < panels.length; j++) {
      var isOn = panels[j].getAttribute('data-panel') === tab;
      panels[j].hidden = !isOn;
      panels[j].classList.toggle('active', isOn);
    }
    var o = opts || {};
    if (!o.silent) {
      try { history.replaceState(null, '', '#' + tab); } catch (e) { location.hash = tab; }
    }
    if (!o.noTrack && state.initialized) { track('tab_switch', { tab: tab }); }
    scheduleCalcEvent();
  }

  /* =====================================================================
   * 8. Events & init
   * ===================================================================== */
  function bindEvents() {
    // tabs
    qsa('.tab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { activateTab(btn.getAttribute('data-tab')); });
      btn.addEventListener('keydown', function (e) {
        var idx = TAB_IDS.indexOf(state.tab);
        var next = null;
        if (e.key === 'ArrowRight') { next = TAB_IDS[(idx + 1) % TAB_IDS.length]; }
        else if (e.key === 'ArrowLeft') { next = TAB_IDS[(idx - 1 + TAB_IDS.length) % TAB_IDS.length]; }
        else if (e.key === 'Home') { next = TAB_IDS[0]; }
        else if (e.key === 'End') { next = TAB_IDS[TAB_IDS.length - 1]; }
        if (next) {
          e.preventDefault();
          activateTab(next);
          var nb = qs('.tab-btn[data-tab="' + next + '"]');
          if (nb) { nb.focus(); }
        }
      });
    });

    window.addEventListener('hashchange', function () {
      var tab = tabFromLocation();
      if (tab && tab !== state.tab) { activateTab(tab, { silent: true }); }
    });

    // lang / theme
    $('lang-toggle').addEventListener('click', function () {
      var next = state.lang === 'ko' ? 'en' : 'ko';
      try { localStorage.setItem('krb-lang', next); } catch (e) { /* ignore */ }
      applyLang(next);
      track('lang_switch', { lang: next });
    });
    $('theme-toggle').addEventListener('click', function () {
      var next = state.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('krb-theme', next); } catch (e) { /* ignore */ }
      applyTheme(next);
    });

    // form inputs (all inside tab panels)
    function onFormChange(e) {
      if (e.target && e.target.closest && e.target.closest('.tab-panel')) {
        recalcAll();
        scheduleCalcEvent();
      }
    }
    document.addEventListener('input', onFormChange);
    document.addEventListener('change', onFormChange);

    // prevent implicit form submission (Enter key) from reloading the page
    qsa('form').forEach(function (f) {
      f.addEventListener('submit', function (ev) { ev.preventDefault(); });
    });

    // compare filter
    qsa('.chip-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filter = btn.getAttribute('data-filter') || 'all';
        qsa('.chip-btn').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        renderCompare();
        track('filter_change', { filter: state.filter });
      });
    });

    // copy / print buttons
    document.addEventListener('click', function (e) {
      var copyBtn = e.target.closest ? e.target.closest('.copy-btn') : null;
      if (copyBtn) { copySummary(copyBtn.getAttribute('data-tab')); return; }
      var printBtn = e.target.closest ? e.target.closest('.print-btn') : null;
      if (printBtn) { printTab(printBtn.getAttribute('data-tab')); return; }
      var gear = e.target.closest ? e.target.closest('.gear-card[data-affiliate]') : null;
      if (gear) { track('affiliate_click', { item: gear.getAttribute('data-affiliate'), network: 'aliexpress' }); return; }
      var gum = e.target.closest ? e.target.closest('[data-gumroad]') : null;
      if (gum) { track('gumroad_click', { item: gum.getAttribute('data-gumroad') }); return; }
      var off = e.target.closest ? e.target.closest('[data-official]') : null;
      if (off) { track('official_click', { site: off.getAttribute('data-official') }); return; }
    });

    window.addEventListener('beforeprint', function () {
      $('print-summary').innerHTML = printHTML(state.tab);
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () { /* ignore */ });
      });
    }
  }

  function init() {
    // language: URL ?lang= > localStorage > default ko
    var lang = null;
    try { lang = new URLSearchParams(location.search).get('lang'); } catch (e) { lang = null; }
    if (lang !== 'ko' && lang !== 'en') {
      try { lang = localStorage.getItem('krb-lang'); } catch (e2) { lang = null; }
    }
    if (lang !== 'ko' && lang !== 'en') { lang = 'ko'; }
    state.lang = lang;

    // theme
    var theme = null;
    try { theme = localStorage.getItem('krb-theme'); } catch (e3) { theme = null; }
    applyTheme(theme === 'dark' ? 'dark' : 'light');

    bindEvents();
    applyLang(lang);
    // applyLang sets state.lang again from arg
    var y = $('year'); if (y) { y.textContent = String(new Date().getFullYear()); }

    var initialTab = tabFromLocation() || 'earned';
    state.initialized = true;
    activateTab(initialTab, { silent: true, noTrack: true });

    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
