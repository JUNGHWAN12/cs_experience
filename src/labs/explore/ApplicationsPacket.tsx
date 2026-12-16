import { useState } from 'react';
import { Laptop, Mail, Router, Server } from 'lucide-react';
import { simulatePacketRouting, type NodeId } from '../network-lab/engine';
import { Activity } from './Activity';

const route = simulatePacketRouting({
  protocol: 'UDP',
  congestedLink: 'none',
  dropPacketIndex: -1,
  message: '안녕',
  mtuBytes: 8,
});
const hops = route.steps.flatMap(step =>
  step.kind === 'hop' && step.fromNode && step.toNode && step.header
    ? [{ from: step.fromNode, to: step.toNode, ...step.header }]
    : [],
);
const path = [hops[0].from, ...hops.map(hop => hop.to)];

function deviceName(id: NodeId) {
  return id === 'HostA' ? '내 PC' : id === 'HostB' ? '서버' : id;
}

function RouteMap({ index }: { index: number }) {
  const hop = hops[index];
  const location = `${deviceName(hop.from)} → ${deviceName(hop.to)}`;
  return (
    <div role="img" aria-label={`${path.map(deviceName).join(' → ')} 중 현재 ${location}`}>
      <div className="mb-3 flex items-center justify-between gap-2 text-sm font-semibold">
        <span>보내는 내용 “{route.packets[0].payload}”</span>
        <span className="text-emerald-800">{index + 1} / {hops.length} 구간</span>
      </div>
      <div className="relative grid grid-cols-5 text-center">
        <div className="absolute inset-x-[10%] top-[13px] h-0.5 bg-slate-300 sm:top-[19px]">
          <div
            className="relative flex h-0.5 w-1/4 items-center justify-center bg-emerald-700 transition-[left] duration-300"
            style={{ left: `${100 * index / hops.length}%` }}
          >
            <Mail className="absolute size-4 rounded-sm bg-amber-100 text-amber-900 sm:size-5" />
          </div>
        </div>
        {path.map(id => {
          const Icon = id === 'HostA' ? Laptop : id === 'HostB' ? Server : Router;
          const colors = id === hop.to ? 'bg-emerald-800 text-white border-emerald-800'
            : id === hop.from ? 'bg-white text-emerald-800 border-emerald-700'
            : 'bg-white text-slate-500 border-slate-300';
          return (
            <div key={id} className="relative grid justify-items-center gap-1 text-sm font-semibold">
              <div className={`grid size-7 place-items-center rounded-lg border-2 sm:size-10 sm:rounded-xl ${colors}`}>
                <Icon className="size-4 sm:size-5" />
              </div>
              {deviceName(id)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PacketRoute() {
  const [index, setIndex] = useState(0);
  const hop = hops[index];
  const previous = hops[index - 1];
  const last = index === hops.length - 1;
  const changes = previous && [
    previous.dstIP === hop.dstIP ? 'IP 그대로' : 'IP 바뀜',
    previous.dstMAC === hop.dstMAC ? 'MAC 그대로' : 'MAC 바뀜',
  ].join(' · ');
  return (
    <Activity
      controls={
        <button className="primary" type="button" disabled={last} onClick={() => setIndex(index + 1)}>
          다음 구간
        </button>
      }
      result={
        <>
          <div>{deviceName(hop.from)} → {deviceName(hop.to)} ({hop.dstMAC}){last && ' 도착'}</div>
          {changes || '첫 구간의 주소를 확인하세요.'}
        </>
      }
    >
      <RouteMap index={index} />
      <table aria-label="구간별 받는 주소" className="w-full text-center text-sm">
        <thead>
          <tr>
            <th scope="col" className="py-1.5">구간</th>
            <th scope="col">최종 목적지 IP</th>
            <th scope="col">다음 장비 MAC</th>
          </tr>
        </thead>
        <tbody className="font-mono">
          <tr className="bg-white/75 text-slate-600">
            <th scope="row" className="py-2 font-sans">이전</th>
            <td>{previous?.dstIP ?? '—'}</td>
            <td>{previous?.dstMAC ?? '—'}</td>
          </tr>
          <tr className="border-t border-emerald-100 bg-white font-semibold text-emerald-900">
            <th scope="row" className="py-2 font-sans">지금</th>
            <td>{hop.dstIP}</td>
            <td>
              <span className={previous && previous.dstMAC !== hop.dstMAC ? 'rounded bg-amber-100 px-2 py-1 text-amber-950' : ''}>
                {hop.dstMAC}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
      <small className="text-right text-slate-600">MAC 주소는 짧게 줄여 표시했어요.</small>
    </Activity>
  );
}
