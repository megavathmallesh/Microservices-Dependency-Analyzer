'use client';

import { useState, useEffect } from 'react';
import styles from './page.module.css';

type Service = {
  id: string;
  name: string;
  status: 'online' | 'degraded' | 'offline';
  team: string;
};

type ImpactAnalysis = {
  rootName: string;
  impactedServices: Array<{ id: string; name: string; team: string }>;
  dependencies: Array<{ id: string; name: string; team: string }>;
  databases: Array<{ id: string; name: string; type: string; relation: string }>;
};

export default function Home() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedService, setSelectedService] = useState<Service | null>(null);
  const [impactData, setImpactData] = useState<ImpactAnalysis | null>(null);
  const [impactLoading, setImpactLoading] = useState(false);

  useEffect(() => {
    fetch('/api/services')
      .then(res => {
        if (!res.ok) throw new Error('Failed to fetch');
        return res.json();
      })
      .then(data => setServices(data.services || []))
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSelectService = async (service: Service) => {
    setSelectedService(service);
    setImpactLoading(true);
    setImpactData(null);
    try {
      const res = await fetch(`/api/impact?serviceId=${service.id}`);
      if (!res.ok) throw new Error('Failed to fetch impact analysis');
      const data = await res.json();
      setImpactData(data);
    } catch (err: any) {
      console.error(err);
      setImpactData(null); // Keep error simple for now
    } finally {
      setImpactLoading(false);
    }
  };

  if (loading) {
    return <main className="container"><div className={styles.loading}>Loading network data...</div></main>;
  }

  if (error) {
    return <main className="container"><div className={styles.emptyState}>Error: {error}. Is the database connected?</div></main>;
  }

  return (
    <main className={`container ${styles.main}`}>
      <header className={`animate-fade-in ${styles.header}`}>
        <h1>Microservices Dependency Analyzer</h1>
        <p>Select a service to analyze its transitive downstream impact and upstream dependencies.</p>
      </header>

      <section className="animate-fade-in">
        <div className={styles.grid}>
          {services.map((service) => (
            <div 
              key={service.id} 
              className={`glass-panel ${styles.card}`}
              onClick={() => handleSelectService(service)}
              style={{
                borderColor: selectedService?.id === service.id ? 'var(--primary)' : 'var(--glass-border)'
              }}
            >
              <div className={styles.cardHeader}>
                <h3 className={styles.cardTitle}>{service.name}</h3>
                <span className={`status-badge ${service.status}`}>
                  {service.status}
                </span>
              </div>
              <div className={styles.teamName}>
                Owned by: {service.team}
              </div>
            </div>
          ))}
        </div>
      </section>

      {selectedService && (
        <section className={`animate-fade-in ${styles.impactSection}`}>
          <h2>Analysis for {selectedService.name}</h2>
          
          {impactLoading ? (
            <div className={styles.loading}>Running multi-hop traversal query...</div>
          ) : impactData ? (
            <div className={styles.impactGrid}>
              <div className={styles.impactColumn}>
                <h3>⚠️ Downstream Impact</h3>
                <p>Services that will fail if {selectedService.name} goes down.</p>
                {impactData.impactedServices.length === 0 ? (
                  <div className={styles.emptyState}>No downstream services impacted.</div>
                ) : (
                  impactData.impactedServices.map(s => (
                    <div key={s.id} className={styles.impactItem}>
                      <span className={styles.itemName}>{s.name}</span>
                      <span className={styles.itemMuted}>Team: {s.team}</span>
                    </div>
                  ))
                )}
              </div>

              <div className={styles.impactColumn}>
                <h3>🔗 Upstream Dependencies</h3>
                <p>Services that {selectedService.name} relies on.</p>
                {impactData.dependencies.length === 0 ? (
                  <div className={styles.emptyState}>No upstream services.</div>
                ) : (
                  impactData.dependencies.map(s => (
                    <div key={s.id} className={styles.impactItem}>
                      <span className={styles.itemName}>{s.name}</span>
                      <span className={styles.itemMuted}>Team: {s.team}</span>
                    </div>
                  ))
                )}
              </div>

              <div className={styles.impactColumn}>
                <h3>💾 Data Stores</h3>
                <p>Databases used by this service.</p>
                {impactData.databases.length === 0 ? (
                  <div className={styles.emptyState}>No databases accessed.</div>
                ) : (
                  impactData.databases.map(d => (
                    <div key={`${d.id}-${d.relation}`} className={styles.impactItem}>
                      <span className={styles.itemName}>{d.name}</span>
                      <span className={styles.itemMuted}>Type: {d.type} | {d.relation}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </main>
  );
}
