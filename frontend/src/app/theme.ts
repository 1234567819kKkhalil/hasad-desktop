import { theme as antdTheme, type ThemeConfig } from 'antd'

export const palette = {
  primary: '#0f3d3e',
  primaryLight: '#1d5c5a',
  gold: '#b8935a',
  goldLight: '#e2c48d',
  cream: '#f7f3ec',
  ink: '#1f2a2a',
  success: '#2f7d5b',
  warning: '#c98a2b',
  danger: '#b5473a',
  info: '#2d6a8a',
}

/** ألوان المخططات (تعمل في الفاتح والداكن) */
export const chartColors = ['#1d6b67', '#b8935a', '#5b8c9e', '#c26d4f', '#7b6aa8', '#4f8a4a', '#d0a95c', '#8f5f7a', '#3f7f95', '#a3794a']

export function buildTheme(mode: 'light' | 'dark', fontFamily: string): ThemeConfig {
  const dark = mode === 'dark'
  return {
    algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: dark ? '#3a8f89' : palette.primary,
      colorInfo: dark ? '#3a8f89' : palette.primary,
      colorSuccess: palette.success,
      colorWarning: palette.warning,
      colorError: palette.danger,
      colorLink: dark ? '#d8b878' : palette.primaryLight,
      colorBgLayout: dark ? '#0b1516' : palette.cream,
      colorBgContainer: dark ? '#12201f' : '#ffffff',
      colorBgElevated: dark ? '#162826' : '#ffffff',
      colorBorderSecondary: dark ? '#22403d' : '#ece4d6',
      colorBorder: dark ? '#2b4a47' : '#ddd3c2',
      colorText: dark ? '#e9efe9' : palette.ink,
      borderRadius: 12,
      borderRadiusLG: 18,
      fontFamily,
      fontSize: 14,
      controlHeight: 40,
      boxShadowTertiary: dark ? '0 1px 2px rgba(0,0,0,.4)' : '0 1px 2px rgba(15,61,62,.06), 0 8px 24px -12px rgba(15,61,62,.12)',
    },
    components: {
      Layout: {
        siderBg: dark ? '#0a1a1a' : palette.primary,
        headerBg: dark ? '#0f1d1c' : 'rgba(255,255,255,.82)',
        headerHeight: 68,
        headerPadding: '0 24px',
      },
      Menu: {
        darkItemBg: 'transparent',
        darkSubMenuItemBg: 'transparent',
        darkItemSelectedBg: 'rgba(226,196,141,.16)',
        darkItemSelectedColor: palette.goldLight,
        darkItemColor: 'rgba(255,255,255,.78)',
        darkItemHoverColor: '#fff',
        darkGroupTitleColor: 'rgba(226,196,141,.65)',
        itemBorderRadius: 10,
        itemHeight: 44,
        iconSize: 17,
      },
      Card: { headerFontSize: 16, paddingLG: 22 },
      Table: {
        headerBg: dark ? '#152826' : '#f4eee3',
        headerColor: dark ? '#d8c9a8' : palette.primary,
        rowHoverBg: dark ? '#183230' : '#faf6ee',
        headerSplitColor: 'transparent',
        cellPaddingBlock: 12,
      },
      Button: { primaryShadow: '0 6px 16px -8px rgba(15,61,62,.6)', fontWeight: 600 },
      Steps: { iconSize: 34 },
      Statistic: { contentFontSize: 30 },
      Tag: { borderRadiusSM: 8 },
      Segmented: { itemSelectedBg: dark ? '#22403d' : '#ffffff' },
    },
  }
}
