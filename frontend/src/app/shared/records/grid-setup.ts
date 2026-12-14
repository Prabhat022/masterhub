import { AllCommunityModule, ModuleRegistry, themeQuartz } from 'ag-grid-community';

// Imported only by the grid page, so AG Grid stays out of the first download (lazy chunk).
ModuleRegistry.registerModules([AllCommunityModule]);

export const gridTheme = themeQuartz.withParams({
  accentColor: '#4f46e5',
  fontFamily: 'inherit',
  fontSize: 13,
  headerFontWeight: 600,
  headerBackgroundColor: '#f8fafc',
  borderRadius: 6,
  wrapperBorderRadius: 10,
  spacing: 7,
});
