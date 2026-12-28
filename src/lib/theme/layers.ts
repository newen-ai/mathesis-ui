// Shared stacking layers. The mobile platform footer sits at z-[120]; overlays that must
// cover it (modals, bottom sheets) use MODAL_LAYER_CLASS and render in a portal on <body>,
// so no ancestor stacking context can trap them below the footer.
// Full class literals keep Tailwind's source scan able to generate them.
export const MOBILE_FOOTER_LAYER_CLASS = "z-[120]";
export const MODAL_LAYER_CLASS = "z-[130]";
