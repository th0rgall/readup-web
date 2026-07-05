// Copyright (C) 2022 reallyread.it, inc.
//
// This file is part of Readup.
//
// Readup is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License version 3 as published by the Free Software Foundation.
//
// Readup is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License version 3 along with Foobar. If not, see <https://www.gnu.org/licenses/>.

import Fetchable from '../../common/Fetchable';
import Request from '../common/serverApi/Request';
import RequestStore from '../common/serverApi/RequestStore';
import HttpEndpoint, { createUrl } from '../../common/HttpEndpoint';
import KeyValuePair from '../../common/KeyValuePair';
import ServerApi from '../common/serverApi/ServerApi';
import { createQueryString } from '../../common/routing/queryString';
import ClientType from '../common/ClientType';
import { DeviceType } from '../../common/DeviceType';

export default class extends ServerApi {
	private _authCookie: KeyValuePair<string, string | null>;
	constructor(
		endpoint: HttpEndpoint,
		clientType: ClientType,
		clientVersion: string,
		deviceType: DeviceType,
		authCookie: KeyValuePair<string, string | null>
	) {
		super(endpoint, new RequestStore(), clientType, clientVersion, deviceType);
		this._authCookie = authCookie;
	}
	public fetchJson<T>(method: 'GET' | 'POST', params: Request) {
		let url = createUrl(this._endpoint, params.path);
		if (method === 'GET') {
			url += createQueryString(params.data);
		}
		const headers: { [key: string]: string } = {
			'X-Readup-Client': this.getClientHeaderValue(),
			Accept: 'application/json',
		};
		const options: RequestInit = {
			method,
			headers,
		};
		if (this.hasAuthCookie() && this.shouldIncludeCredentials) {
			headers['Cookie'] = this._authCookie.key + '=' + this._authCookie.value;
		}
		if (method === 'POST') {
			headers['Content-Type'] = 'application/json';
			options.body = JSON.stringify(params.data);
		}
		return fetch(url, options).then((res) =>
			res.text().then((text) => {
				let body: any;
				try {
					body = text ? JSON.parse(text) : undefined;
				} catch {
					body = text;
				}
				switch (res.status) {
					case 200:
						return body as T;
					case 400:
						return Promise.reject(body);
					case 401:
						return Promise.reject(['Unauthenticated']);
					default:
						return Promise.reject([]);
				}
			})
		);
	}
	public getClientHeaderValue() {
		return `web/app/server#${this._clientType}@${this._clientVersion}`;
	}
	protected get<T>(request: Request, callback: (data: Fetchable<T>) => void) {
		const exchange = this._reqStore.getExchange(request);
		if (exchange?.processed) {
			if (exchange.responseData) {
				return {
					isLoading: false,
					value: exchange.responseData as T,
				};
			} else {
				return {
					isLoading: false,
					errors: exchange.responseErrors,
				};
			}
		} else if (!exchange) {
			this._reqStore.addRequest(request);
		}
		return { isLoading: true };
	}
	protected post<T>(request: Request): Promise<T> {
		return this.fetchJson<T>('POST', request);
	}
	public processRequests() {
		return Promise.all(
			this._reqStore.exchanges
				.filter((exchange) => !exchange.processed)
				.map((exchange) =>
					this.fetchJson('GET', exchange.request)
						.then((value) => {
							exchange.responseData = value;
						})
						.catch((errors) => {
							exchange.responseErrors = errors;
						})
						.finally(() => {
							exchange.processed = true;
						})
				)
		);
	}
	public hasAuthCookie() {
		return !!this._authCookie.value;
	}
	public get exchanges() {
		return this._reqStore.exchanges;
	}
}
