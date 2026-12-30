const assert=require('node:assert/strict');
module.exports=async page=>{
  const tabs=page.locator('aside.inspector').getByRole('tab');
  await tabs.nth(3).click({timeout:5000});
  await page.locator('.snap-list li').first().click({timeout:5000});
  await page.locator('.snap-compare').first().click();
  const pane=page.locator('.snap-compare-pane');
  await pane.locator('.diff ins').first().waitFor({timeout:5000});
  for(const theme of ['light','dark']){
    await page.evaluate(t=>{document.documentElement.dataset.theme=t},theme);
    for(const high of [false,true]){
      const button=pane.locator('.snap-contrast');
      if(await button.getAttribute('aria-pressed')!==String(high))await button.click();
      const ratios=await pane.evaluate(el=>{
        const luminance=color=>color.match(/[0-9.]+/g).slice(0,3).map(n=>Number(n)/255)
          .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
          .reduce((a,c,i)=>a+c*[.2126,.7152,.0722][i],0);
        return ['ins','del'].map(tag=>{
          const style=getComputedStyle(el.querySelector('.diff '+tag));
          const a=luminance(style.color),b=luminance(style.backgroundColor);
          return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        });
      });
      console.log(theme,high,ratios);
      assert(ratios.every(r=>r>=7));
    }
  }
  await tabs.first().click();
  await tabs.nth(3).click();
  await page.locator('.snap-list li').first().click();
  const compare=page.locator('.snap-compare').first();
  if(await compare.getAttribute('aria-pressed')!=='true')await compare.click();
  assert.equal(await pane.locator('.snap-contrast').getAttribute('aria-pressed',{timeout:5000}),'true');
  await tabs.first().click();
};
