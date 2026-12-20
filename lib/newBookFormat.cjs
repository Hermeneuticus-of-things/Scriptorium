function setInitialFormat(project, options) {
  if (!options) return;
  const patch = {};
  if (['left','right','center','justify'].includes(options.align)) patch.align=options.align;
  if (['Georgia','Arial','Times New Roman','Segoe UI','Garamond'].includes(options.font)) patch.font=options.font;
  if (Number.isInteger(options.size) && options.size>=12 && options.size<=32) patch.size=options.size;
  if (['normal','bold'].includes(options.weight)) patch.weight=options.weight;
  if (Object.keys(patch).length) project.defaultFormatting={...project.defaultFormatting,...patch};
}
module.exports={setInitialFormat};
