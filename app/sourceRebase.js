'use strict';
// Conservative three-way merge for changes to a shared .qmd document.
// Both editors work against a base snapshot. Only source ranges unchanged by
// the other editor are replayed, so neither editor can silently overwrite the
// other's modifications. This deliberately refuses ambiguous overlapping edits.
function lines(s){return String(s).match(/[^\n]*\n|[^\n]+$/g)||[];}
function diffHunks(base,edited){
  if(base===edited)return [];
  const a=lines(base),b=lines(edited),n=a.length,m=b.length;
  const aPos=[0],bPos=[0];for(const line of a)aPos.push(aPos.at(-1)+line.length);
  for(const line of b)bPos.push(bPos.at(-1)+line.length);
  // Limit quadratic work on abnormally large presentations. Refusing a
  // non-obvious merge is safer than guessing or blocking the extension host.
  if(n*m>12000000){
    let p=0;while(p<base.length&&p<edited.length&&base[p]===edited[p])p++;
    let q=0;while(q<base.length-p&&q<edited.length-p&&base.at(-1-q)===edited.at(-1-q))q++;
    return [{start:p,end:base.length-q,value:edited.slice(p,edited.length-q)}];
  }
  const dp=new Array(n+1);dp[n]=new Uint32Array(m+1);
  for(let i=n-1;i>=0;i--){
    const row=new Uint32Array(m+1),next=dp[i+1];
    for(let j=m-1;j>=0;j--)row[j]=a[i]===b[j]?next[j+1]+1:Math.max(next[j],row[j+1]);
    dp[i]=row;
  }
  let i=0,j=0,startA=null,startB=null,hunks=[];
  function flush(){if(startA!==null){hunks.push({start:aPos[startA],end:aPos[i],value:edited.slice(bPos[startB],bPos[j])});startA=null;startB=null;}}
  while(i<n||j<m){
    if(i<n&&j<m&&a[i]===b[j]){flush();i++;j++;continue;}
    if(startA===null){startA=i;startB=j;}
    if(i<n&&(j===m||dp[i+1][j]>=dp[i][j+1]))i++;else j++;
  }
  flush();return hunks;
}
function overlaps(a,b){
  if(a.start===a.end&&b.start===b.end)return a.start===b.start;
  if(a.start===a.end)return a.start>=b.start&&a.start<b.end;
  if(b.start===b.end)return b.start>=a.start&&b.start<a.end;
  return a.start<b.end&&b.start<a.end;
}
function rebaseSource(base,local,remote){
  if(typeof base!=='string'||typeof local!=='string'||typeof remote!=='string')throw new Error('Missing source snapshot for merge.');
  if(local===remote)return {source:remote,merged:false};
  if(base===remote)return {source:local,merged:false};
  if(base===local)return {source:remote,merged:true};
  const mine=diffHunks(base,local),theirs=diffHunks(base,remote);
  for(const patch of mine)for(const other of theirs){
    if(overlaps(patch,other))throw new Error('Both editors changed the same source range. Keep both drafts and resolve this specific edit.');
  }
  let result=remote;
  for(let k=mine.length-1;k>=0;k--){
    const patch=mine[k];
    let shift=0;
    for(const other of theirs)if(other.end<=patch.start)shift+=other.value.length-(other.end-other.start);
    const start=patch.start+shift,end=patch.end+shift;
    if(result.slice(start,end)!==base.slice(patch.start,patch.end))
      throw new Error('Could not locate an unchanged source range. No data was overwritten.');
    result=result.slice(0,start)+patch.value+result.slice(end);
  }
  return {source:result,merged:true};
}
module.exports={diffHunks,rebaseSource};
