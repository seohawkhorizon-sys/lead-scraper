'use client';

import {useEffect, useState} from 'react';
import * as XLSX from 'xlsx';

const leadStatuses = ['candidate', 'review', 'skip', 'qualified'];
const outreachStatuses = ['new', 'contacted', 'replied', 'closed'];

export default function Page() {
  const [platform, setPlatform] = useState('builtwithrocket.new');
  const [location, setLocation] = useState('');
  const [country, setCountry] = useState('us');
  const [query, setQuery] = useState('');
  const [pages, setPages] = useState(1);
  const [urls, setUrls] = useState('');
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('all');

  async function api(path, method = 'GET', body) {
    const response = await fetch('/api/' + path, {
      method,
      headers: {'Content-Type': 'application/json'},
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error || response.status);
    return result;
  }

  async function load() {
    try {
      setRows(await api('leads'));
    } catch (error) {
      setMessage(error.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function discover() {
    setBusy(true);
    try {
      const result = await api('discover', 'POST', {platform, location, country, query, pages: Number(pages)});
      setUrls(result.results.map(item => item.url).join('\n'));
      setMessage(`${result.results.length} unique URLs found across ${result.pages} page${result.pages === 1 ? '' : 's'}. Scan to verify locations and save contacts.`);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function scan() {
    setBusy(true);
    let saved = 0;
    let excluded = 0;
    const errors = [];
    const list = [...new Set(urls.split(/\s+/).filter(Boolean))].slice(0, 100);
    for (const [index, url] of list.entries()) {
      setMessage(`Scanning ${index + 1}/${list.length}: ${url}`);
      try {
        const result = await api('scan', 'POST', {url, country, location});
        if (result.excluded) excluded++;
        else saved++;
      } catch (error) {
        errors.push(url + ': ' + error.message);
      }
    }
    await load();
    const errorDetails = errors.slice(0, 4).join(' | ');
    const remainingErrors = errors.length > 4 ? ` | and ${errors.length - 4} more` : '';
    const rateLimited = errors.filter(error => error.toLowerCase().includes('rate-limited')).length;
    setMessage(
      `${saved} saved; ${excluded} outside the selected location; ${errors.length} failed.`
      + (rateLimited ? ` ${rateLimited} robots requests were rate-limited; retry later.` : '')
      + (errorDetails ? ` ${errorDetails}${remainingErrors}` : ''),
    );
    setBusy(false);
  }

  const visible = rows.filter(row => {
    if (filter === 'location_unverified') return row.location_verification !== 'verified';
    return filter === 'all' || row.status === filter;
  });

  function exportFile(extension) {
    const data = visible.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key,
      Array.isArray(value)
        ? value.join('; ')
        : value && typeof value === 'object'
          ? JSON.stringify(value)
          : typeof value === 'string' && /^[=+@\-\t\r]/.test(value)
            ? "'" + value
            : value,
    ])));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(data), 'Leads');
    XLSX.writeFile(workbook, 'leadrescue.' + extension);
  }

  async function update(url, key, value) {
    try {
      await api('leads', 'PATCH', {url, [key]: value});
      await load();
    } catch (error) {
      setMessage(error.message);
    }
  }

  return (
    <main>
      <header>
        <small>WEBSITE MIGRATION PROSPECTING</small>
        <h1>LeadRescue</h1>
        <p>Discover public business websites and review migration opportunities.</p>
      </header>
      <section>
        <h2>Discovery</h2>
        <div className="controls">
          <label>Platform
            <select value={platform} onChange={event => setPlatform(event.target.value)}>
              <option>builtwithrocket.new</option>
              <option>created.app</option>
            </select>
          </label>
          <label>Country code
            <input value={country} onChange={event => setCountry(event.target.value)} placeholder="us" maxLength="2"/>
          </label>
          <label>State / city
            <input value={location} onChange={event => setLocation(event.target.value)} placeholder="Texas or Austin, Texas"/>
          </label>
          <label>Category / custom query
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder="All preset queries"/>
          </label>
          <label>Number of Pages
            <input type="number" min="1" max="10" value={pages} onChange={event => setPages(event.target.value)}/>
          </label>
        </div>
        <button disabled={busy} onClick={discover}>Run discovery</button>
        <p><small>Page count applies to every preset search and increases search API usage.</small></p>
        <h3>Website URLs</h3>
        <textarea rows="7" value={urls} onChange={event => setUrls(event.target.value)} placeholder="Paste HTTPS platform subdomains, one per line"/>
        <button disabled={busy} onClick={scan}>Scan &amp; save (up to 100)</button>
        <p className="message">{message}</p>
      </section>
      <section>
        <h2>Saved leads ({rows.length})</h2>
        <div className="controls">
          <select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">All leads</option>
            {leadStatuses.map(status => <option key={status} value={status}>{status}</option>)}
            <option value="location_unverified">Location Unverified</option>
          </select>
          <button onClick={() => exportFile('csv')}>CSV</button>
          <button onClick={() => exportFile('xlsx')}>Excel</button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>{['Business / Website', 'Location', 'Contacts', 'Socials', 'Review', 'Outreach'].map(label => <th key={label}>{label}</th>)}</tr>
            </thead>
            <tbody>
              {visible.map(row => (
                <tr key={row.url}>
                  <td>{row.name}<br/><a href={row.url} target="_blank" rel="noreferrer">{row.url}</a></td>
                  <td>
                    {[row.city, row.state, row.country || row.country_code].filter(Boolean).join(', ') || 'Not found'}
                    <small>{row.location_verification === 'verified' ? 'Location Verified' : 'Location Unverified'}</small>
                    {(row.location_data?.addresses?.[0]?.address_line || row.location_data?.addresses?.[0]?.street_address) &&
                      <small>{row.location_data.addresses[0].address_line || row.location_data.addresses[0].street_address}</small>}
                  </td>
                  <td>{row.emails?.join(', ')}<br/>{row.phones?.join(', ')}<br/>{row.phone_country_codes?.join(', ')}</td>
                  <td>{row.socials?.map(social => <div key={social}><a href={social} target="_blank" rel="noreferrer">{social}</a></div>)}</td>
                  <td>
                    <select value={row.status} onChange={event => update(row.url, 'status', event.target.value)}>
                      {leadStatuses.map(status => <option key={status} disabled={['candidate', 'qualified'].includes(status) && row.location_verification !== 'verified'}>{status}</option>)}
                    </select>
                    <small>{row.reason}</small>
                  </td>
                  <td>
                    <select value={row.outreach} onChange={event => update(row.url, 'outreach', event.target.value)}>
                      {outreachStatuses.map(status => <option key={status}>{status}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
