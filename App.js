import React, { useState, useEffect } from 'react';
import { Calculator, TrendingUp, DollarSign, Send, Download, Plus, BarChart3, Sparkles, Save, RefreshCw, Smartphone } from 'lucide-react';

const App = () => {
  const [transactions, setTransactions] = useState([]);
  const [formData, setFormData] = useState({
    montant: '',
    pays: 'togo',
    operation: 'ENVOI',
    methode: 'tmoney',
    notes: ''
  });
  const [calcResult, setCalcResult] = useState(null);
  const [stats, setStats] = useState(null);
  const [dbReady, setDbReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState('idle');

  // ==================== IndexedDB Setup ====================
  const DB_NAME = 'FastExchangeDB';
  const DB_VERSION = 1;
  const STORE_NAME = 'transactions';

  const initDB = () => {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        setDbReady(true);
        resolve(request.result);
      };

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          objectStore.createIndex('date', 'date', { unique: false });
          objectStore.createIndex('pays', 'pays', { unique: false });
        }
      };
    });
  };

  const saveToIndexedDB = async (transaction) => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.put(transaction);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  };

  const loadFromIndexedDB = async () => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const data = request.result.sort((a, b) => b.id - a.id);
        resolve(data);
      };
      request.onerror = () => reject(request.error);
    });
  };

  const deleteFromIndexedDB = async (id) => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  };

  // Charger les données au démarrage
  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await loadFromIndexedDB();
        setTransactions(data);
        calculerStats(data);
      } catch (error) {
        console.error('Erreur chargement IndexedDB:', error);
      }
    };
    loadData();
  }, []);

  // ==================== Tarifs et calculs ====================
  const tarifsGeneraux = [
    { min: 1, max: 500, commission: 25 },
    { min: 501, max: 1000, commission: 45 },
    { min: 1001, max: 1700, commission: 75 },
    { min: 1701, max: 2500, commission: 110 },
    { min: 2501, max: 3500, commission: 135 },
    { min: 3501, max: 5000, commission: 180 },
    { min: 5001, max: 10000, commission: 240 },
  ];

  const tarifsTogo = [
    { min: 1, max: 500, commission: 25 },
    { min: 501, max: 1000, commission: 40 },
    { min: 1001, max: 1700, commission: 60 },
    { min: 1701, max: 2500, commission: 85 },
    { min: 2501, max: 3500, commission: 100 },
    { min: 3501, max: 5000, commission: 135 },
    { min: 5001, max: 10000, commission: 185 },
  ];

  const fraisBase = [
    { min: 1, max: 500, frais: 50 },
    { min: 501, max: 1000, frais: 75 },
    { min: 1001, max: 5000, frais: 100 },
    { min: 5001, max: 8000, frais: 280 },
    { min: 8001, max: 15000, frais: 280 },
    { min: 15001, max: 20000, frais: 320 },
    { min: 20001, max: 50000, frais: 600 },
    { min: 50001, max: 100000, frais: 1000 },
    { min: 100001, max: 200000, frais: 3100 },
    { min: 200001, max: 300000, frais: 3700 },
    { min: 300001, max: 500000, frais: 4200 },
    { min: 500001, max: 850000, frais: 4400 },
    { min: 850001, max: 900000, frais: 4600 },
    { min: 900001, max: 950000, frais: 4900 },
    { min: 950001, max: 1000000, frais: 5100 },
    { min: 1000001, max: 1100000, frais: 5400 },
    { min: 1100001, max: 1150000, frais: 5900 },
    { min: 1150001, max: 1200000, frais: 6200 },
    { min: 1200001, max: 1250000, frais: 6500 },
    { min: 1250001, max: 1300000, frais: 6800 },
    { min: 1300001, max: 1350000, frais: 7000 },
    { min: 1350001, max: 1400000, frais: 7300 },
    { min: 1400001, max: 1450000, frais: 7600 },
    { min: 1450001, max: 1500000, frais: 7800 },
    { min: 1500001, max: 2000000, frais: 9700 },
  ];

  const getFraisSimple = (montantFCFA) => {
    const tranche = fraisBase.find(t => montantFCFA >= t.min && montantFCFA <= t.max);
    return tranche ? tranche.frais : 0;
  };

  const optimiserFrais = (montantFCFA) => {
    const fraisSimple = getFraisSimple(montantFCFA);
    
    const strategies = [
      { tranches: [montantFCFA], description: 'Transfert unique' },
    ];

    if (montantFCFA > 100000) {
      const nbTranches100k = Math.floor(montantFCFA / 100000);
      const reste100k = montantFCFA % 100000;
      
      const tranches100k = Array(nbTranches100k).fill(100000);
      if (reste100k > 0) tranches100k.push(reste100k);
      
      strategies.push({
        tranches: tranches100k,
        description: `${nbTranches100k} x 100k${reste100k > 0 ? ' + ' + reste100k : ''}`
      });
    }

    const resultats = strategies.map(strat => {
      const fraisTotal = strat.tranches
        .filter(t => t > 0)
        .reduce((sum, t) => sum + getFraisSimple(t), 0);
      
      return {
        ...strat,
        fraisTotal,
        economie: fraisSimple - fraisTotal
      };
    });

    const meilleure = resultats.reduce((best, current) => 
      current.fraisTotal < best.fraisTotal ? current : best
    );

    return {
      fraisOptimise: meilleure.fraisTotal,
      fraisSansOptimisation: fraisSimple,
      economie: meilleure.economie,
      strategie: meilleure.description,
      tranches: meilleure.tranches.filter(t => t > 0),
      toutesStrategies: resultats.sort((a, b) => a.fraisTotal - b.fraisTotal)
    };
  };

  const calculerCommission = (montant, pays) => {
    const tarifs = pays === 'togo' ? tarifsTogo : tarifsGeneraux;
    
    if (montant > 10000) {
      const pourcentage = pays === 'togo' ? 0.03 : 0.035;
      return montant * pourcentage;
    }
    
    const tranche = tarifs.find(t => montant >= t.min && montant <= t.max);
    return tranche ? tranche.commission : 0;
  };

  const calculerFrais = (montantFCFA, pays, operation) => {
    if (operation === 'RETRAIT') {
      return {
        frais: 0,
        optimise: false,
        details: null
      };
    }
    
    if (pays === 'togo') {
      const optimisation = optimiserFrais(montantFCFA);
      return {
        frais: optimisation.fraisOptimise,
        optimise: optimisation.economie > 0,
        details: optimisation
      };
    }
    
    if (pays === 'cote_ivoire') {
      const frais = montantFCFA * 0.01;
      return { frais, optimise: false, details: null };
    }
    
    const frais = montantFCFA * 0.015;
    return { frais, optimise: false, details: null };
  };

  const calculerTransaction = () => {
    const montantDH = parseFloat(formData.montant);
    if (!montantDH || montantDH <= 0) {
      alert('Veuillez entrer un montant valide');
      return;
    }

    const montantFCFA = montantDH * 60;
    const commission = calculerCommission(montantDH, formData.pays);
    const resultFrais = calculerFrais(montantFCFA, formData.pays, formData.operation);
    const fraisDH = resultFrais.frais / 60;
    const benefice = commission - fraisDH;
    const marge = commission > 0 ? (benefice / commission * 100) : 0;

    const result = {
      montantDH,
      montantFCFA,
      commission,
      fraisFCFA: resultFrais.frais,
      fraisDH: fraisDH.toFixed(2),
      benefice: benefice.toFixed(2),
      marge: marge.toFixed(2),
      optimise: resultFrais.optimise,
      detailsOptimisation: resultFrais.details
    };

    setCalcResult(result);
  };

  const ajouterTransaction = async () => {
    if (!calcResult) {
      alert('Veuillez d\'abord calculer la transaction');
      return;
    }

    const transaction = {
      date: new Date().toISOString().split('T')[0],
      heure: new Date().toLocaleTimeString('fr-FR'),
      montantDH: calcResult.montantDH,
      montantFCFA: calcResult.montantFCFA,
      pays: formData.pays,
      operation: formData.operation,
      methode: formData.methode,
      commission: calcResult.commission,
      frais: parseFloat(calcResult.fraisDH),
      benefice: parseFloat(calcResult.benefice),
      optimise: calcResult.optimise,
      notes: formData.notes,
      id: Date.now()
    };

    try {
      await saveToIndexedDB(transaction);
      const newTransactions = [transaction, ...transactions];
      setTransactions(newTransactions);
      setFormData({ ...formData, montant: '', notes: '' });
      setCalcResult(null);
      calculerStats(newTransactions);
      alert('✅ Transaction enregistrée dans votre téléphone !');
    } catch (error) {
      console.error('Erreur sauvegarde:', error);
      alert('❌ Erreur lors de la sauvegarde');
    }
  };

  const calculerStats = (data) => {
    if (data.length === 0) {
      setStats(null);
      return;
    }

    const totalTransactions = data.length;
    const totalVolume = data.reduce((sum, t) => sum + t.montantDH, 0);
    const totalCommission = data.reduce((sum, t) => sum + t.commission, 0);
    const totalFrais = data.reduce((sum, t) => sum + t.frais, 0);
    const totalBenefice = data.reduce((sum, t) => sum + t.benefice, 0);
    const margeGlobale = totalCommission > 0 ? (totalBenefice / totalCommission * 100) : 0;
    const nbOptimises = data.filter(t => t.optimise).length;

    const parPays = data.reduce((acc, t) => {
      if (!acc[t.pays]) acc[t.pays] = { count: 0, benefice: 0 };
      acc[t.pays].count++;
      acc[t.pays].benefice += t.benefice;
      return acc;
    }, {});

    const envois = data.filter(t => t.operation === 'ENVOI').length;
    const retraits = data.filter(t => t.operation === 'RETRAIT').length;

    setStats({
      totalTransactions,
      totalVolume: totalVolume.toFixed(2),
      totalCommission: totalCommission.toFixed(2),
      totalFrais: totalFrais.toFixed(2),
      totalBenefice: totalBenefice.toFixed(2),
      margeGlobale: margeGlobale.toFixed(2),
      nbOptimises,
      parPays,
      envois,
      retraits
    });
  };

  const exporterCSV = () => {
    if (transactions.length === 0) {
      alert('Aucune transaction à exporter');
      return;
    }

    const headers = ['Date', 'Heure', 'Montant DH', 'Montant FCFA', 'Pays', 'Opération', 'Méthode', 'Commission', 'Frais', 'Bénéfice', 'Optimisé', 'Notes'];
    const csv = [
      headers.join(','),
      ...transactions.map(t => [
        t.date,
        t.heure,
        t.montantDH,
        t.montantFCFA,
        t.pays,
        t.operation,
        t.methode,
        t.commission,
        t.frais,
        t.benefice,
        t.optimise ? 'OUI' : 'NON',
        `"${t.notes || ''}"`
      ].join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fast_exchange_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    
    alert('📥 Fichier CSV téléchargé dans vos fichiers !');
  };

  const exporterJSON = () => {
    if (transactions.length === 0) {
      alert('Aucune transaction à exporter');
      return;
    }

    const json = JSON.stringify(transactions, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fast_exchange_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
    
    alert('📥 Fichier JSON téléchargé dans vos fichiers !');
  };

  useEffect(() => {
    calculerStats(transactions);
  }, [transactions]);

  const paysLabels = {
    togo: 'Togo',
    cote_ivoire: 'Côte d\'Ivoire',
    niger: 'Niger',
    autres: 'Autres pays'
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Header avec statut PWA */}
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <h1 className="text-3xl font-bold text-indigo-900 mb-2 flex items-center">
                <Smartphone className="mr-2" /> Fast Exchange PWA
              </h1>
              <p className="text-gray-600">Application mobile avec stockage local</p>
            </div>
            <div className="text-right">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-3 h-3 rounded-full ${dbReady ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
                <span className="text-sm text-gray-600">
                  {dbReady ? '✅ Stockage actif' : '⏳ Chargement...'}
                </span>
              </div>
              <div className="text-sm text-gray-500">Taux de change</div>
              <div className="text-2xl font-bold text-indigo-600">1 DH = 60 FCFA</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Formulaire */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <Calculator className="mr-2" /> Nouvelle Transaction
              </h2>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Montant (DH)
                  </label>
                  <input
                    type="number"
                    value={formData.montant}
                    onChange={(e) => setFormData({ ...formData, montant: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                    placeholder="Exemple: 5000"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Pays de destination
                  </label>
                  <select
                    value={formData.pays}
                    onChange={(e) => setFormData({ ...formData, pays: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="togo">🇹🇬 Togo (Optimisation auto)</option>
                    <option value="cote_ivoire">🇨🇮 Côte d'Ivoire</option>
                    <option value="niger">🇳🇪 Niger</option>
                    <option value="autres">🌍 Autres pays</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Type d'opération
                  </label>
                  <select
                    value={formData.operation}
                    onChange={(e) => setFormData({ ...formData, operation: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="ENVOI">📤 ENVOI</option>
                    <option value="RETRAIT">📥 RETRAIT</option>
                  </select>
                </div>

                {formData.pays === 'togo' && formData.operation === 'ENVOI' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Méthode de paiement
                    </label>
                    <select
                      value={formData.methode}
                      onChange={(e) => setFormData({ ...formData, methode: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="tmoney">TMoney</option>
                      <option value="moov">Moov Money</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (optionnel)
                </label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                  placeholder="Client, référence..."
                />
              </div>

              <button
                onClick={calculerTransaction}
                className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors flex items-center justify-center"
              >
                <Calculator className="mr-2" size={20} /> Calculer avec optimisation
              </button>
            </div>

            {/* Résultat du calcul */}
            {calcResult && (
              <div className={`rounded-lg shadow-lg p-6 border-2 ${
                calcResult.optimise 
                  ? 'bg-gradient-to-r from-emerald-50 to-green-50 border-emerald-300' 
                  : 'bg-gradient-to-r from-green-50 to-emerald-50 border-green-200'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-bold text-green-800">Résultat du calcul</h3>
                  {calcResult.optimise && (
                    <span className="flex items-center bg-emerald-600 text-white px-3 py-1 rounded-full text-sm font-semibold">
                      <Sparkles className="mr-1" size={16} /> Optimisé !
                    </span>
                  )}
                </div>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="bg-white p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Montant en FCFA</div>
                    <div className="text-2xl font-bold text-indigo-600">
                      {calcResult.montantFCFA.toLocaleString()} FCFA
                    </div>
                  </div>
                  
                  <div className="bg-white p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Commission</div>
                    <div className="text-2xl font-bold text-blue-600">
                      {calcResult.commission.toFixed(2)} DH
                    </div>
                  </div>
                  
                  <div className="bg-white p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Frais supportés</div>
                    <div className="text-2xl font-bold text-orange-600">
                      {calcResult.fraisDH} DH
                    </div>
                    <div className="text-xs text-gray-500">
                      ({calcResult.fraisFCFA.toFixed(0)} FCFA)
                    </div>
                  </div>
                  
                  <div className="bg-white p-4 rounded-lg">
                    <div className="text-sm text-gray-600">Bénéfice NET</div>
                    <div className={`text-2xl font-bold ${parseFloat(calcResult.benefice) > 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {calcResult.benefice} DH
                    </div>
                    <div className="text-xs text-gray-500">
                      Marge: {calcResult.marge}%
                    </div>
                  </div>
                </div>

                {calcResult.detailsOptimisation && calcResult.optimise && (
                  <div className="bg-white rounded-lg p-4 mb-4">
                    <h4 className="font-bold text-gray-800 mb-3 flex items-center">
                      <Sparkles className="mr-2 text-emerald-600" size={18} />
                      Optimisation appliquée
                    </h4>
                    
                    <div className="bg-emerald-50 border-l-4 border-emerald-500 p-3 mb-3">
                      <div className="font-semibold text-emerald-800">
                        💰 Économie: {calcResult.detailsOptimisation.economie.toFixed(0)} FCFA ({(calcResult.detailsOptimisation.economie / 60).toFixed(2)} DH)
                      </div>
                      <div className="text-sm text-emerald-700 mt-1">
                        Stratégie: {calcResult.detailsOptimisation.strategie}
                      </div>
                    </div>

                    <div className="text-sm">
                      <span className="font-medium">Fractionnement:</span>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {calcResult.detailsOptimisation.tranches.map((tranche, idx) => (
                          <span key={idx} className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-xs font-semibold">
                            {tranche.toLocaleString()} FCFA
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <button
                  onClick={ajouterTransaction}
                  className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors flex items-center justify-center"
                >
                  <Save className="mr-2" size={20} /> Enregistrer dans le téléphone
                </button>
              </div>
            )}
          </div>

          {/* Statistiques et Export */}
          <div>
            <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                <BarChart3 className="mr-2" /> Statistiques
              </h2>
              
              {stats ? (
                <div className="space-y-3">
                  <div className="bg-indigo-50 p-3 rounded-lg">
                    <div className="text-sm text-gray-600">Transactions</div>
                    <div className="text-xl font-bold text-indigo-600">{stats.totalTransactions}</div>
                  </div>
                  
                  <div className="bg-blue-50 p-3 rounded-lg">
                    <div className="text-sm text-gray-600">Volume total</div>
                    <div className="text-xl font-bold text-blue-600">{stats.totalVolume} DH</div>
                  </div>
                  
                  <div className="bg-green-50 p-3 rounded-lg">
                    <div className="text-sm text-gray-600">Bénéfice total</div>
                    <div className="text-xl font-bold text-green-600">{stats.totalBenefice} DH</div>
                    <div className="text-xs text-gray-500">Marge: {stats.margeGlobale}%</div>
                  </div>

                  {stats.nbOptimises > 0 && (
                    <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                      <div className="text-sm text-emerald-700 flex items-center">
                        <Sparkles className="mr-1" size={14} />
                        Optimisées
                      </div>
                      <div className="text-xl font-bold text-emerald-600">{stats.nbOptimises}</div>
                    </div>
                  )}
                  
                  <div className="border-t pt-3">
                    <div className="text-sm font-medium text-gray-700 mb-2">Par type</div>
                    <div className="flex justify-between text-sm">
                      <span>Envois: {stats.envois}</span>
                      <span>Retraits: {stats.retraits}</span>
                    </div>
                  </div>
                  
                  <div className="border-t pt-3">
                    <div className="text-sm font-medium text-gray-700 mb-2">Par pays</div>
                    {Object.entries(stats.parPays).map(([pays, data]) => (
                      <div key={pays} className="flex justify-between text-sm mb-1">
                        <span>{paysLabels[pays]}: {data.count}</span>
                        <span className="font-semibold text-green-600">
                          {data.benefice.toFixed(2)} DH
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-gray-500 text-center py-8">Aucune transaction</p>
              )}
            </div>

            {/* Boutons d'export */}
            <div className="space-y-3">
              <button
                onClick={exporterCSV}
                disabled={transactions.length === 0}
                className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center disabled:bg-gray-400"
              >
                <Download className="mr-2" size={20} /> Exporter CSV
              </button>

              <button
                onClick={exporterJSON}
                disabled={transactions.length === 0}
                className="w-full bg-purple-600 text-white py-3 rounded-lg font-semibold hover:bg-purple-700 transition-colors flex items-center justify-center disabled:bg-gray-400"
              >
                <Download className="mr-2" size={20} /> Exporter JSON
              </button>
            </div>
          </div>
        </div>

        {/* Liste des transactions */}
        {transactions.length > 0 && (
          <div className="bg-white rounded-lg shadow-lg p-6 mt-6">
            <h2 className="text-xl font-bold text-gray-800 mb-4">Dernières transactions (Stockage local)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left">Date</th>
                    <th className="px-4 py-2 text-left">Montant</th>
                    <th className="px-4 py-2 text-left">Pays</th>
                    <th className="px-4 py-2 text-left">Type</th>
                    <th className="px-4 py-2 text-right">Bénéfice</th>
                    <th className="px-4 py-2 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 10).map((t) => (
                    <tr key={t.id} className="border-t hover:bg-gray-50">
                      <td className="px-4 py-2 text-xs">{t.date} {t.heure}</td>
                      <td className="px-4 py-2 font-semibold">{t.montantDH} DH</td>
                      <td className="px-4 py-2">{paysLabels[t.pays]}</td>
                      <td className="px-4 py-2">
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${
                          t.operation === 'ENVOI' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'
                        }`}>
                          {t.operation}
                        </span>
                      </td>
                      <td className={`px-4 py-2 text-right font-bold ${
                        t.benefice > 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {t.benefice.toFixed(2)} DH
                      </td>
                      <td className="px-4 py-2 text-center">
                        {t.optimise && (
                          <span className="inline-flex items-center text-emerald-600">
                            <Sparkles size={16} />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {transactions.length > 10 && (
              <p className="text-sm text-gray-500 text-center mt-4">
                Affichage de 10 sur {transactions.length} transactions • Exportez pour voir toutes
              </p>
            )}
          </div>
        )}

        {/* Guide d'installation PWA */}
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-lg shadow-lg p-6 mt-6 border-2 border-indigo-200">
          <h3 className="text-lg font-bold text-indigo-900 mb-4 flex items-center">
            <Smartphone className="mr-2" /> 📱 Installation sur mobile
          </h3>
          
          <div className="space-y-4 text-sm">
            <div>
              <h4 className="font-semibold text-gray-800 mb-2">Sur Android (Chrome):</h4>
              <ol className="list-decimal list-inside space-y-1 text-gray-700">
                <li>Appuyez sur le menu ⋮ en haut à droite</li>
                <li>Sélectionnez "Ajouter à l'écran d'accueil"</li>
                <li>Confirmez l'installation</li>
                <li>L'app apparaîtra sur votre écran d'accueil 🎉</li>
              </ol>
            </div>

            <div>
              <h4 className="font-semibold text-gray-800 mb-2">Sur iOS (Safari):</h4>
              <ol className="list-decimal list-inside space-y-1 text-gray-700">
                <li>Appuyez sur le bouton Partager 📤</li>
                <li>Sélectionnez "Sur l'écran d'accueil"</li>
                <li>Confirmez l'ajout</li>
                <li>L'app sera installée 🎉</li>
              </ol>
            </div>

            <div className="bg-white rounded-lg p-4 border border-indigo-200">
              <h4 className="font-semibold text-indigo-900 mb-2">✅ Avantages:</h4>
              <ul className="space-y-1 text-gray-700">
                <li>• Fonctionne hors ligne</li>
                <li>• Données stockées dans votre téléphone</li>
                <li>• Export CSV/JSON vers vos fichiers</li>
                <li>• Pas besoin d'internet pour l'utiliser</li>
                <li>• Sécurisé et privé (local uniquement)</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;