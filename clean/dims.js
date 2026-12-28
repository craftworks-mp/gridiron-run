// Sizes the players, the field and the movement share. No 3D library here, so the background worker stays light.
export const BN={pel:0,chest:1,head:2,thL:3,shL:4,ftL:5,thR:6,shR:7,ftR:8,uaL:9,faL:10,haL:11,uaR:12,faR:13,haR:14},NB=15;
export const D={hip:.895,hx:.108,th:.42,sh:.39,ank:.085,waist:.13,sx:.285,sy:.355,ua:.285,fa:.265,neck:.50};
export const KX=.54,LOS0=62,X=fx=>{const d=fx-26.65;return d*(.72-(.72-KX)*Math.abs(d)/26.65)},Z=ay=>LOS0-ay;
