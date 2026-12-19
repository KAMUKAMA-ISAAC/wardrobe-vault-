export function nextFailure(previous,now){
 const prior=previous&&Number.isFinite(previous.count)&&Number.isFinite(previous.at)&&now-previous.at<86400000?previous:{count:0};
 const count=prior.count+1;
 const delay=count%5===0?(count>=10?300000:60000):0;
 return {count,at:now,until:now+delay};
}
export function remainingSeconds(record,now){return Math.max(0,Math.ceil(((record?.until||0)-now)/1000));}
