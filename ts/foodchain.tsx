'use client';

import { useEffect, useRef, useState } from 'react';
import { loadChartJs } from '@/ts/chartjs';

const WIDTH = 1000;
const HEIGHT = 1000;
const RADIUS = 6;
const START_PLANTS = 200;
const REPRO_CHANCE = 1 / 2000;
const PLANT_SPREAD = 60;
const PLANT_SPACE = 8.5;
const HERB_COUNT = 25;
const HERB_SPEED = 0.2;
const CARN_COUNT = 5;
const CARN_SPEED = 0.3;
const CARN_FULL = 6000;
const CARN_START = 5000;
const CARN_MATE = 5000;
const CARN_MATE_COST = 1000;
const CARN_BIRTH = 2000;
const TURN = 0.25;
const FULL_ENERGY = 3000;
const PLANT_ENERGY = 500;
const HERB_ENERGY = 1500;
const SEEK_FOOD = 1500;
const SEEK_MATE = 2500;
const HERB_RANGE = 100;
const CARN_RANGE = 200;
const MATE_ENERGY = 2500;
const MATE_COST = 1000;
const BIRTH_ENERGY = 1000;
const CHART_TICKS = 100;
const CHART_POINTS = 300;

type Plant = {
    x: number;
    y: number;
};

type Animal = Plant & {
    id: number;
    angle: number;
    energy: number;
};

function newPlant(): Plant {
    return {
        x: RADIUS + Math.random() * (WIDTH - 2 * RADIUS),
        y: RADIUS + Math.random() * (HEIGHT - 2 * RADIUS),
    };
}

function offspring(parent: Plant): Plant {
    const angle = Math.random() * Math.PI * 2;
    const distance = 2 * RADIUS + Math.random() * PLANT_SPREAD;
    return {
        x: Math.max(RADIUS, Math.min(WIDTH - RADIUS, parent.x + Math.cos(angle) * distance)),
        y: Math.max(RADIUS, Math.min(HEIGHT - RADIUS, parent.y + Math.sin(angle) * distance)),
    };
}

function nearest<T extends Plant>(from: Plant, targets: T[], range: number, eligible?: (target: T) => boolean): T | null {
    let closest: T | null = null;
    let best = range * range;
    for (const target of targets) {
        if (eligible && !eligible(target)) continue;
        const dx = target.x - from.x;
        const dy = target.y - from.y;
        const distance = dx * dx + dy * dy;
        if (distance < best) {
            best = distance;
            closest = target;
        }
    }
    return closest;
}

function move(animal: Animal, target: Plant | null, speed: number, flee = false) {
    if (target) {
        animal.angle = Math.atan2(target.y - animal.y, target.x - animal.x) + (flee ? Math.PI : 0);
    } else {
        animal.angle += (Math.random() - 0.5) * TURN;
    }
    animal.x += Math.cos(animal.angle) * speed;
    animal.y += Math.sin(animal.angle) * speed;
    if (animal.x < RADIUS || animal.x > WIDTH - RADIUS) {
        animal.angle = Math.PI - animal.angle;
        animal.x = Math.max(RADIUS, Math.min(WIDTH - RADIUS, animal.x));
    }
    if (animal.y < RADIUS || animal.y > HEIGHT - RADIUS) {
        animal.angle = -animal.angle;
        animal.y = Math.max(RADIUS, Math.min(HEIGHT - RADIUS, animal.y));
    }
}

function draw(ctx: CanvasRenderingContext2D, plants: Plant[], herbivores: Animal[], carnivores: Animal[]) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#2f9e44';
    for (const plant of plants) {
        ctx.beginPath();
        ctx.arc(plant.x, plant.y, RADIUS, 0, Math.PI * 2);
        ctx.fill();
    }

    for (const [animals, hue] of [[herbivores, 217], [carnivores, 0]] as const) {
        const reserve = animals === carnivores ? CARN_FULL : FULL_ENERGY;
        for (const animal of animals) {
            const full = Math.min(1, animal.energy / reserve);
            ctx.beginPath();
            ctx.arc(animal.x, animal.y, RADIUS, 0, Math.PI * 2);
            ctx.fillStyle = `hsl(${hue} ${Math.round(full * 90)}% ${Math.round(100 - full * 40)}%)`;
            ctx.fill();
            ctx.lineWidth = 1;
            ctx.strokeStyle = '#64748b';
            ctx.stroke();
        }
    }

    ctx.lineWidth = 5;
    ctx.strokeStyle = '#dddddd';
    ctx.strokeRect(0, 0, WIDTH, HEIGHT);
}

export default function FoodChain() {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<HTMLCanvasElement | null>(null);
    const [count, setCount] = useState(START_PLANTS);
    const [herbCount, setHerbCount] = useState(HERB_COUNT);
    const [carnCount, setCarnCount] = useState(CARN_COUNT);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;

        const plants: Plant[] = Array.from({ length: START_PLANTS }, newPlant);
        const herbivores: Animal[] = Array.from({ length: HERB_COUNT }, (_, index) => ({
            id: index,
            x: RADIUS + Math.random() * (WIDTH - 2 * RADIUS),
            y: RADIUS + Math.random() * (HEIGHT - 2 * RADIUS),
            angle: Math.random() * Math.PI * 2,
            energy: FULL_ENERGY,
        }));
        const carnivores: Animal[] = Array.from({ length: CARN_COUNT }, (_, index) => ({
            id: HERB_COUNT + index,
            x: RADIUS + Math.random() * (WIDTH - 2 * RADIUS),
            y: RADIUS + Math.random() * (HEIGHT - 2 * RADIUS),
            angle: Math.random() * Math.PI * 2,
            energy: CARN_START,
        }));
        const history = {
            labels: [0],
            plants: [START_PLANTS],
            herbivores: [HERB_COUNT],
            carnivores: [CARN_COUNT],
        };
        let ticks = 0;
        let nextId = HERB_COUNT + CARN_COUNT;
        let contacts = new Set<string>();
        let chart: any = null;
        let cancelled = false;

        loadChartJs().then(() => {
            if (cancelled || !chartRef.current) return;
            const Chart = (window as any).Chart;
            if (!Chart) return;
            chart = new Chart(chartRef.current, {
                type: 'line',
                data: {
                    labels: history.labels.slice(),
                    datasets: [
                        { label: 'Plants', data: history.plants.slice(), borderColor: '#2f9e44', pointRadius: 0, fill: false, yAxisID: 'plants' },
                        { label: 'Herbivores', data: history.herbivores.slice(), borderColor: '#3b82f6', pointRadius: 0, fill: false, yAxisID: 'animals' },
                        { label: 'Carnivores', data: history.carnivores.slice(), borderColor: '#ef4444', pointRadius: 0, fill: false, yAxisID: 'animals' },
                    ],
                },
                options: {
                    maintainAspectRatio: false,
                    animation: { duration: 0 },
                    legend: { display: true },
                    tooltips: { enabled: false },
                    hover: { mode: null },
                    scales: {
                        xAxes: [{ scaleLabel: { display: true, labelString: 'Seconds' } }],
                        yAxes: [
                            { id: 'plants', type: 'linear', position: 'left', ticks: { beginAtZero: true }, scaleLabel: { display: true, labelString: 'Plants' } },
                            { id: 'animals', type: 'linear', position: 'right', ticks: { beginAtZero: true }, gridLines: { drawOnChartArea: false }, scaleLabel: { display: true, labelString: 'Animals' } },
                        ],
                    },
                },
            });
        }).catch(console.error);

        const step = () => {
            ticks++;
            let changed = false;
            let changedHerbs = false;
            let changedCarns = false;
            const parents = plants.length;
            for (let index = 0; index < parents; index++) {
                if (Math.random() < REPRO_CHANCE) {
                    const child = offspring(plants[index]);
                    const crowded = plants.some(plant => {
                        const dx = child.x - plant.x;
                        const dy = child.y - plant.y;
                        return dx * dx + dy * dy < PLANT_SPACE * PLANT_SPACE;
                    });
                    if (!crowded) {
                        plants.push(child);
                        changed = true;
                    }
                }
            }

            for (let herbIndex = herbivores.length - 1; herbIndex >= 0; herbIndex--) {
                const herbivore = herbivores[herbIndex];
                herbivore.energy--;
                if (herbivore.energy <= 0) {
                    herbivores.splice(herbIndex, 1);
                    changedHerbs = true;
                    continue;
                }
                const danger = nearest(herbivore, carnivores, HERB_RANGE);
                let target: Plant | null = danger;
                if (!danger && herbivore.energy < SEEK_FOOD) {
                    target = nearest(herbivore, plants, HERB_RANGE);
                } else if (!danger && herbivore.energy > SEEK_MATE) {
                    target = nearest(herbivore, herbivores, HERB_RANGE, other => other !== herbivore && other.energy > SEEK_MATE);
                }
                move(herbivore, target, HERB_SPEED, !!danger);

                for (let index = plants.length - 1; index >= 0; index--) {
                    if (herbivore.energy > FULL_ENERGY - PLANT_ENERGY) break;
                    const plant = plants[index];
                    const dx = herbivore.x - plant.x;
                    const dy = herbivore.y - plant.y;
                    if (dx * dx + dy * dy <= (2 * RADIUS) ** 2) {
                        plants.splice(index, 1);
                        herbivore.energy += PLANT_ENERGY;
                        changed = true;
                    }
                }
            }

            for (let carnIndex = carnivores.length - 1; carnIndex >= 0; carnIndex--) {
                const carnivore = carnivores[carnIndex];
                carnivore.energy--;
                if (carnivore.energy <= 0) {
                    carnivores.splice(carnIndex, 1);
                    changedCarns = true;
                    continue;
                }
                const hungry = carnivore.energy <= CARN_FULL - HERB_ENERGY;
                let target: Animal | null = null;
                if (hungry) {
                    target = nearest(carnivore, herbivores, CARN_RANGE);
                } else if (carnivore.energy > CARN_MATE) {
                    target = nearest(carnivore, carnivores, CARN_RANGE, other => other !== carnivore && other.energy > CARN_MATE);
                }
                move(carnivore, target, CARN_SPEED);
                if (hungry) {
                    for (let herbIndex = herbivores.length - 1; herbIndex >= 0; herbIndex--) {
                        const herbivore = herbivores[herbIndex];
                        const dx = carnivore.x - herbivore.x;
                        const dy = carnivore.y - herbivore.y;
                        if (dx * dx + dy * dy <= (2 * RADIUS) ** 2) {
                            herbivores.splice(herbIndex, 1);
                            carnivore.energy += HERB_ENERGY;
                            changedHerbs = true;
                            break;
                        }
                    }
                }
            }

            const touching = new Set<string>();
            for (const animals of [herbivores, carnivores]) {
                const carn = animals === carnivores;
                const mateEnergy = carn ? CARN_MATE : MATE_ENERGY;
                const mateCost = carn ? CARN_MATE_COST : MATE_COST;
                const birthEnergy = carn ? CARN_BIRTH : BIRTH_ENERGY;
                const adults = animals.length;
                for (let firstIndex = 0; firstIndex < adults - 1; firstIndex++) {
                    const first = animals[firstIndex];
                    for (let secondIndex = firstIndex + 1; secondIndex < adults; secondIndex++) {
                        const second = animals[secondIndex];
                        const dx = first.x - second.x;
                        const dy = first.y - second.y;
                        if (dx * dx + dy * dy > (2 * RADIUS) ** 2) continue;

                        const pair = `${first.id}:${second.id}`;
                        touching.add(pair);
                        if (contacts.has(pair) || first.energy <= mateEnergy || second.energy <= mateEnergy) continue;

                        first.energy -= mateCost;
                        second.energy -= mateCost;
                        animals.push({
                            id: nextId++,
                            x: (first.x + second.x) / 2,
                            y: (first.y + second.y) / 2,
                            angle: Math.random() * Math.PI * 2,
                            energy: birthEnergy,
                        });
                        if (animals === herbivores) changedHerbs = true;
                        else changedCarns = true;
                    }
                }
            }
            contacts = touching;

            if (changed) setCount(plants.length);
            if (changedHerbs) setHerbCount(herbivores.length);
            if (changedCarns) setCarnCount(carnivores.length);
            const noAnimals = herbivores.length === 0 && carnivores.length === 0;
            if (ticks % CHART_TICKS === 0 || noAnimals) {
                history.labels.push(ticks / CHART_TICKS);
                history.plants.push(plants.length);
                history.herbivores.push(herbivores.length);
                history.carnivores.push(carnivores.length);
                if (history.labels.length > CHART_POINTS) {
                    history.labels.shift();
                    history.plants.shift();
                    history.herbivores.shift();
                    history.carnivores.shift();
                }
                if (chart) {
                    chart.data.labels = history.labels.slice();
                    chart.data.datasets[0].data = history.plants.slice();
                    chart.data.datasets[1].data = history.herbivores.slice();
                    chart.data.datasets[2].data = history.carnivores.slice();
                    chart.update();
                }
            }
            draw(ctx, plants, herbivores, carnivores);
            if (noAnimals) window.clearInterval(interval);
        };

        draw(ctx, plants, herbivores, carnivores);
        const interval = window.setInterval(step, 10);
        return () => {
            cancelled = true;
            window.clearInterval(interval);
            chart?.destroy();
        };
    }, []);

    return (
        <div style={{ marginTop: 24 }}>
            <div style={{ textAlign: 'center', marginBottom: 8 }}>
                Plants: <strong>{count}</strong> | Herbivores: <strong>{herbCount}</strong> | Carnivores: <strong>{carnCount}</strong>
            </div>
            <div className="app-square" style={{ position: 'relative', height: '12rem', marginBottom: 16 }}>
                <canvas ref={chartRef} aria-label="Plant, herbivore and carnivore populations over time" role="img" />
            </div>
            <canvas
                ref={canvasRef}
                width={WIDTH}
                height={HEIGHT}
                aria-label="Field of stationary plants, herbivores and carnivores"
                role="img"
                className="app-square"
            />
        </div>
    );
}
