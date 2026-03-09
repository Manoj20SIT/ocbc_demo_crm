import { useState, useEffect } from 'react';
import './App.css';

const API_BASE = import.meta.env.VITE_API_BASE;

function App() {
  const [profiles, setProfiles] = useState([]);
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchKey, setSearchKey] = useState('');
  const [error, setError] = useState('');
  
  // Case Modal State
  const [showCaseModal, setShowCaseModal] = useState(false);
  const [caseDescription, setCaseDescription] = useState('');

  useEffect(() => {
    fetchProfiles();
  }, []);

  const fetchProfiles = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/profiles`);
      const data = await response.json();
      if (Array.isArray(data)) {
        setProfiles(data);
      } else {
        console.error('API returned non-array:', data);
        setError(data.detail || 'Failed to fetch profiles');
        setProfiles([]);
      }
      setLoading(false);
    } catch (err) {
      setError('Failed to fetch profiles');
      setProfiles([]);
      setLoading(false);
    }
  };

  const handleSelectProfile = async (profile) => {
    setSelectedProfile(profile);
    setCases([]);
    await fetchCases(profile.key);
  };

  const fetchCases = async (cid) => {
    try {
      const response = await fetch(`${API_BASE}/cases?cid=${cid}`);
      const data = await response.json();
      setCases(data);
    } catch (err) {
      console.error('Failed to fetch cases', err);
    }
  };
const generateTPIN = async () => {
  if (!selectedProfile) return;
  setLoading(true);
  try {
    const response = await fetch(`${API_BASE}/profiles/${selectedProfile.key}/generate-tpin`, {
      method: 'POST',
    });
    const data = await response.json();

    let message = `New TPIN: ${data.tpin}`;
    if (data.sms_sent) {
      message += "\n\nSMS sent successfully to registered mobile number!";
    } else {
      message += "\n\nNote: SMS delivery failed or mobile number not available.";
    }
    alert(message);

    // Refresh profile details
    await refreshSelectedProfile(selectedProfile.key);
  } catch (err) {
    setError('Failed to generate TPIN');
    setLoading(false);
  }
};

  const blockCard = async () => {
    if (!selectedProfile) return;
    if (!window.confirm('Are you sure you want to block this card?')) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/profiles/${selectedProfile.key}/block-card`, {
        method: 'POST',
      });
      if (response.ok) {
        const data = await response.json();
        let message = 'Card blocked successfully';
        if (data.sms_sent) {
          message += "\n\nSMS sent successfully to registered mobile number!";
        } else {
          message += "\n\nNote: SMS delivery failed or mobile number not available.";
        }
        alert(message);
        await refreshSelectedProfile(selectedProfile.key);
      } else {
        const err = await response.json();
        setError(err.detail || 'Failed to block card');
      }
    } catch (err) {
      setError('Failed to block card');
    } finally {
      setLoading(false);
    }
  };

  const unblockCard = async () => {
    if (!selectedProfile) return;
    if (!window.confirm('Are you sure you want to unblock this card?')) return;
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/profiles/${selectedProfile.key}/unblock-card`, {
        method: 'POST',
      });
      if (response.ok) {
        const data = await response.json();
        let message = 'Card unblocked successfully';
        if (data.sms_sent) {
          message += "\n\nSMS sent successfully to registered mobile number!";
        } else {
          message += "\n\nNote: SMS delivery failed or mobile number not available.";
        }
        alert(message);
        await refreshSelectedProfile(selectedProfile.key);
      } else {
        const err = await response.json();
        setError(err.detail || 'Failed to unblock card');
      }
    } catch (err) {
      setError('Failed to unblock card');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCase = async () => {
    if (!caseDescription.trim()) {
      alert('Please enter a description');
      return;
    }
    if (caseDescription.length > 300) {
      alert('Description is too long (max 300 chars)');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API_BASE}/profiles/${selectedProfile.key}/cases`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ case_description: caseDescription })
      });
      if (response.ok) {
        const data = await response.json();
        alert(`Case created successfully! ID: ${data.case_id}`);
        setCaseDescription('');
        setShowCaseModal(false);
        await fetchCases(selectedProfile.key);
      } else {
        const err = await response.json();
        alert(`Failed to create case: ${err.detail}`);
      }
    } catch (err) {
      console.error('Error creating case:', err);
      alert('Failed to create case');
    } finally {
      setLoading(false);
    }
  };

  const refreshSelectedProfile = async (key) => {
    try {
      const updatedProfileResponse = await fetch(`${API_BASE}/profiles/${key}`);
      const profileData = await updatedProfileResponse.json();
      setSelectedProfile(profileData);
      setProfiles(prev => [...prev.map(p => p.key === key ? profileData : p)]);
    } catch (err) {
      console.error('Failed to refresh profile', err);
    } finally {
      setLoading(false);
    }
  };

  const maskValue = (value, visibleLast = 4) => {
    if (!value) return 'N/A';
    const str = String(value);
    if (str.length <= visibleLast) return str;
    return '*'.repeat(str.length - visibleLast) + str.slice(-visibleLast);
  };

  const maskEmail = (email) => {
    if (!email) return 'N/A';
    const parts = email.split('@');
    if (parts.length !== 2) return email;
    const name = parts[0];
    const domain = parts[1];
    if (name.length <= 6) return email;
    const maskedName = name.slice(0, 3) + '*'.repeat(name.length - 6) + name.slice(-3);
    return maskedName + '@' + domain;
  };

  const maskTPIN = (tpin) => {
    if (!tpin) return 'Not Set';
    const str = String(tpin);
    if (str.length <= 2) return str;
    return '*'.repeat(str.length - 2) + str.slice(-2);
  };

  const formatExpiryDate = (dateStr) => {
    if (!dateStr || dateStr.length !== 8) return dateStr || 'N/A';
    const year = dateStr.substring(0, 4);
    const month = dateStr.substring(4, 6);
    const day = dateStr.substring(6, 8);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day}-${months[parseInt(month) - 1]}-${year}`;
  };

  const filteredProfiles = profiles.filter(p => 
    p.first_name?.toLowerCase().includes(searchKey.toLowerCase()) ||
    p.last_name?.toLowerCase().includes(searchKey.toLowerCase()) ||
    p.key?.includes(searchKey)
  );

  return (
    <div className="crm-container">
      <header className="crm-header">
        <h1>OCBC Banking CRM</h1>
      </header>

      <div className="crm-main">
        <aside className="crm-sidebar">
          <div className="search-box">
            <input 
              type="text" 
              placeholder="Search by Name or Key..." 
              value={searchKey}
              onChange={(e) => setSearchKey(e.target.value)}
            />
          </div>
          <div className="profile-list">
            {loading && profiles.length === 0 ? <p>Loading profiles...</p> : 
              filteredProfiles.map(p => (
                <div 
                  key={p.key} 
                  className={`profile-item ${selectedProfile?.key === p.key ? 'selected' : ''}`}
                  onClick={() => handleSelectProfile(p)}
                >
                  <p className="name">{p.first_name} {p.last_name}</p>
                  <p className="key">ID: {p.key}</p>
                </div>
              ))
            }
          </div>
        </aside>

        <section className="crm-content">
          {selectedProfile ? (
            <div className="profile-details">
              <div className="profile-header">
                <h2>Customer Name: {selectedProfile.first_name} {selectedProfile.last_name}</h2>
                <div className="actions">
                  <button onClick={generateTPIN} disabled={loading}>Generate TPIN</button>
                  {selectedProfile.customer_card_status === 'blocked' ? (
                    <button onClick={unblockCard} className="success" disabled={loading}>UnBlock Card</button>
                  ) : (
                    <button onClick={blockCard} className="danger" disabled={loading}>Block Card</button>
                  )}
                </div>
              </div>

              <div className="details-grid">
                <div className="detail-card">
                  <h3>Basic Information</h3>
                  <p><strong>Account #:</strong> {maskValue(selectedProfile.account_number)}</p>
                  <p><strong>Email:</strong> {maskEmail(selectedProfile.email_address)}</p>
                  <p><strong>Mobile:</strong> {maskValue(selectedProfile.registered_mobile_number)}</p>
                  <p><strong>Language:</strong> {selectedProfile.preferred_language}</p>
                </div>

                <div className="detail-card">
                  <h3>Security & Card</h3>
                  <p><strong>Card Status:</strong> <span className={`status ${selectedProfile.customer_card_status}`}>{selectedProfile.customer_card_status}</span></p>
                  <p><strong>Card Number:</strong> {maskValue(selectedProfile.customer_card_number)}</p>
                  <p><strong>TPIN:</strong> {maskTPIN(selectedProfile.tpin)}</p>
                  <p><strong>TPIN Expiry:</strong> {formatExpiryDate(selectedProfile.tpin_exp_date)}</p>
                  <p><strong>Balance:</strong> ${selectedProfile.account_balance?.toLocaleString()}</p>
                </div>
              </div>

              <div className="case-history">
                <div className="section-header">
                  <h3>Case History</h3>
                  <button className="primary-btn" onClick={() => setShowCaseModal(true)}>New Case</button>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Case ID</th>
                      <th className="desc-header">Description</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cases.length > 0 ? cases.map(c => (
                      <tr key={c.key}>
                        <td>{c.key}</td>
                        <td className="desc-cell">
                          <div className="scroll-desc">{c.case_description}</div>
                        </td>
                        <td><span className={`status ${c.case_status?.toLowerCase()}`}>{c.case_status}</span></td>
                      </tr>
                    )) : (
                      <tr>
                        <td colSpan="3">No cases found for this customer.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="no-selection">
              <p>Select a customer from the sidebar to view details</p>
            </div>
          )}
        </section>
      </div>

      {showCaseModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Create New Case</h3>
            <textarea 
              placeholder="Enter case description (max 300 characters)..." 
              maxLength={300}
              value={caseDescription}
              onChange={(e) => setCaseDescription(e.target.value)}
            />
            <div className="char-count">{caseDescription.length}/300</div>
            <div className="modal-actions">
              <button className="secondary" onClick={() => setShowCaseModal(false)}>Cancel</button>
              <button className="primary" onClick={handleCreateCase} disabled={loading}>Create Case</button>
            </div>
          </div>
        </div>
      )}

      {error && <div className="error-toast" onClick={() => setError('')}>{error}</div>}
    </div>
  );
}

export default App;
