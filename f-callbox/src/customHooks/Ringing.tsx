import React, { useEffect, useState } from 'react';
type Props = {
    // color: string,
    // strokeWidth: number,
    // size: number,
    // speed: number,
    // // TODO: Should delay 
    // delay:number,
    // fps: number,
    // distance: number,
}

const  Ringing: React.FC<Props> =  ({children}) => {
  const color='red', strokeWidth=9, size=120, speed=2000, fps=60, distance=100;
    const [state, setState] = useState<any>({
        radius1: size / 4,
        radius2: 0,
        opacity1: 0.0,
        opacity2: 0.0,
        intervalFn: null

    });
    const  performTick = ()=> {
      var maxRadius = (size / 2) - strokeWidth;
      // Calculates how far the radius should move one eact tick
      var stepDistance = maxRadius / (fps * (speed / 1000))
      var newRadius1 = (state.radius1 % maxRadius) + stepDistance;
      var newRadius2 = (state.radius2 % maxRadius) + stepDistance;
      var newOpacity1 = 1 - (newRadius1 / (maxRadius))
      var newOpacity2 = 1 - (newRadius2 / (maxRadius))
    
      setState({
          radius1: newRadius1,
          radius2: newRadius2,
          opacity1: newOpacity1,
          opacity2: newOpacity2
      });
    };
    useEffect(()=>{
        var intervalFn = setInterval(function() {
            window.requestAnimationFrame(performTick)
        }, 1000 / fps)
        setState({
            intervalFn: intervalFn
        });
        return () => {
          clearInterval(state.intervalFn)
        }
    },[])
   
  return (
    <div style={{ display: 'inline-block', fontSize: '0', position: 'relative' }}>
      <div
        className="content z-50 relative text-center mx-0 my-auto text-3xl"
        style={{padding: "30px" }}
      >
        <div className="inline-block relative"> {children} </div>{' '}
      </div>
      <svg
        style={{ position: 'absolute', zIndex: 0, top: 0, left: '0', right: '0' }}
        viewBox={'0 0 ' + size + ' ' + size}
        preserveAspectRatio="xMidYMid"
      >
        <rect
          x="0"
          y="0"
          width={String(size)}
          height={String(size)}
          fill="#ffffff"
          style={{ fill: 'rgb(254, 254, 254)' }}
        ></rect>
        <circle
          cx={String(size / 2)}
          cy={String(size / 2)}
          r={String(state.radius1)}
          fill="none"
          strokeWidth={String(strokeWidth)}
          strokeLinecap="round"
          style={{ stroke: color }}
          opacity={String(state.opacity1)}
        ></circle>{' '}
      </svg>{' '}
    </div>
  );
}
export default Ringing;