/**
 * 모션 토큰. 기준 문서: /DESIGN.md (5절), emil 원칙.
 * 이 패키지는 RN에 의존하지 않으므로 곡선은 cubic-bezier 숫자로 둔다.
 * 앱에서는 Easing.bezier(...ease.out)처럼 펼쳐 쓴다.
 */

export const ease = {
  /** 등장·퇴장 기본. ease-in은 쓰지 않는다 */
  out: [0.23, 1, 0.32, 1],
  /** 화면 위 이동·변형 */
  inOut: [0.77, 0, 0.175, 1],
  /** iOS 시트 */
  sheet: [0.32, 0.72, 0, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/** ms. UI 애니메이션은 300ms 미만. 퇴장은 등장보다 빠르게 */
export const duration = { press: 120, small: 180, medium: 240, exit: 180 } as const;

/** Reanimated withSpring 설정 (duration + dampingRatio 방식) */
export const spring = {
  settle: { duration: 400, dampingRatio: 1 },
  snapBack: { duration: 400, dampingRatio: 0.8 },
  sheet: { duration: 300, dampingRatio: 0.8 },
} as const;

/** 누를 수 있는 요소의 눌림 배율 */
export const pressScale = 0.97;

/** 처음 등장하는 리스트의 스태거(ms). 일정하지 않게 줄어든다 */
export const staggerDelays = [0, 50, 90, 120, 145, 165] as const;
